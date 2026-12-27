package org.debatespeak.authify.service;

import java.util.*;
import java.time.Instant;
import jakarta.servlet.http.HttpServletRequest;
import org.debatespeak.authify.entity.*;
import org.debatespeak.authify.repository.*;
import org.debatespeak.authify.exception.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.data.domain.PageRequest;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import org.springframework.beans.factory.annotation.Autowired;

@RestController
@RequestMapping("/api/v1")
public class ReportController {
    @Autowired AuthService auth;
    @Autowired HttpServletRequest request;
    @Autowired RoomRepository rooms;
    @Autowired RoomParticipantRepository seats;
    @Autowired TranscriptSegmentRepository lines;
    @Autowired DebateSessionRepository sessions;
    @Autowired UserRepository users;
    @Autowired TopicRepository topics;
    @Autowired PrivateAnalysis remote;
    @Autowired FeedbackReportStore feedbackReports;
    @Autowired DebatePrivacy privacy;
    @Autowired TranscriptionService transcripts;

    private UUID viewer() {
        return auth.requireCurrentUser(request.getHeader("Authorization")).getId();
    }

    private ApiException denied() {
        return new ApiException(HttpStatus.FORBIDDEN,"not_allowed","Access denied");
    }

    private RoomEntity ended(UUID id, UUID user) {
        if (seats.findByRoomIdAndUserId(id,user).isEmpty()) throw denied();
        return rooms.findById(id).filter(r -> "ENDED".equals(r.getStatus()))
                .orElseThrow(() -> new ApiException(HttpStatus.CONFLICT,"not_ended","Debate has not ended"));
    }

    private String motion(RoomEntity room) {
        return room.getOriginalMotion()!=null ? room.getOriginalMotion() :
                topics.findById(room.getTopicId()).orElseThrow().getMotion();
    }

    private Map<String,Object> pending(RoomEntity room, boolean processing, boolean retry) {
        var result = new LinkedHashMap<String,Object>();
        result.put("motion",motion(room));
        result.put("can_retry",retry);
        for (String part : List.of("summary","language","argument","practice","evidence"))
            result.put(part,Map.of("status",processing ? "PROCESSING" : "UNAVAILABLE"));
        return result;
    }

    private Map<String,Object> project(RoomEntity room, DebateSessionEntity session, UUID user) {
        String state = session.getAnalysisDispatch();
        var saved = feedbackReports.read(room.getId(), user);
        if ("PENDING".equals(state)) return rewriting(saved, pending(room,true,false));
        // While a job runs, a saved report is from before a retry.
        if (saved.isPresent() && !"ACCEPTED".equals(state)) return saved.get();
        if ("ACCEPTED".equals(state) || "PARTIAL".equals(state) || "READY".equals(state)) {
            Map<String,Object> data;
            try {
                data = remote.feedback(session.jobId(),user);
            } catch (ApiException offline) {
                if (saved.isPresent()) return saved.get();
                throw offline;
            }
            if (!data.isEmpty()) {
                // The session is shared: AnalysisDispatch.reconcile closes it after saving both reports.
                session.setAnalysisDispatch("ACCEPTED");
                if ("PROCESSING".equals(FeedbackReportStore.status(data))) return rewriting(saved, data);
                feedbackReports.saveIfFinished(room.getId(), user, session.jobId(), data);
                return feedbackReports.read(room.getId(), user).orElse(data);
            }
            if (saved.isPresent()) return saved.get();
            state = "EXPIRED";
            session.setAnalysisDispatch(state);
        }
        return pending(room,false,feedbackReports.canRetry(room.getId(), user, state));
    }

    /** While a job runs, the saved ready parts stay readable. Parts of two runs are never mixed. */
    private Map<String,Object> rewriting(Optional<Map<String,Object>> saved, Map<String,Object> running) {
        if (saved.isEmpty() || !"READY".equals(FeedbackReportStore.status(saved.get()))) return running;
        var result = new LinkedHashMap<>(saved.get());
        for (String part : FeedbackReportStore.PARTS)
            if (!FeedbackReportStore.isReady(result,part)) result.put(part,Map.of("status","PROCESSING"));
        result.put("can_retry",false);
        return result;
    }

    @Transactional
    @GetMapping({"/rooms/{id}/feedback","/debates/{id}/report"})
    public Object feedback(@PathVariable UUID id) {
        UUID user = viewer();
        var room = ended(id,user);
        return project(room,sessions.findLockedByRoomId(id).orElseThrow(),user);
    }

    @Transactional
    @PostMapping({"/rooms/{id}/feedback/retry","/debates/{id}/analysis/retry"})
    public Object retry(@PathVariable UUID id) {
        UUID user = viewer();
        var room = ended(id,user);
        var session = sessions.findLockedByRoomId(id).orElseThrow();
        if (!Boolean.TRUE.equals(project(room,session,user).get("can_retry")))
            throw new ApiException(HttpStatus.CONFLICT,"retry_denied","Retry unavailable");
        if (!session.allowRetry(Instant.now()))
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,"slow_down","Try again later");
        if (remote.retry(session.jobId())) session.setAnalysisDispatch("ACCEPTED");
        else session.invalidate(true); // The service has no such job: send the debate as a new one.
        return pending(room,true,false);
    }

    @DeleteMapping("/debates/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void erase(@PathVariable UUID id) {
        UUID user = viewer();
        ended(id,user);
        privacy.delete(id,user,false);
    }

    @GetMapping({"/rooms/{id}/transcript/export","/debates/{id}/transcript/export"})
    public Object export(@PathVariable UUID id) {
        return org.springframework.http.ResponseEntity.ok()
                .header("Content-Disposition","attachment; filename=transcript.json")
                .body(transcripts.read(id,viewer()));
    }

    @Transactional
    @RequestMapping(value="/rooms/{id}/transcript/{line}/flag",method={RequestMethod.PUT,RequestMethod.DELETE})
    public Object flag(@PathVariable UUID id,@PathVariable UUID line) {
        UUID user = viewer();
        ended(id,user);
        var session = sessions.findLockedByRoomId(id).orElseThrow();
        var item = lines.findById(line).filter(l -> id.equals(l.getRoomId()))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND,"missing","Unknown line"));
        if (!user.equals(item.getUserId()) || !"SPOKEN".equals(item.getSource())) throw denied();
        boolean value = request.getMethod().equals("PUT");
        if (item.isFlagged()!=value) {
            item.setFlagged(value);
            privacy.invalidate(session);
        }
        return ((List<?>)transcripts.read(id,user).get("lines")).stream()
                .filter(row -> line.equals(((Map<?,?>)row).get("id"))).findFirst().orElseThrow();
    }

    @Transactional
    @GetMapping({"/me/debates","/debates/history"})
    public Object history(@RequestParam(defaultValue="1") int page) {
        var user = viewer();
        if (page<1 || page>1000000) throw new ApiException(HttpStatus.BAD_REQUEST,"page","Invalid page");
        for (var seat : seats.findByUserId(user)) {
            rooms.findById(seat.getRoomId()).filter(r -> "LIVE".equals(r.getStatus()))
                    .ifPresent(r -> roomService.get(users.findById(user).orElseThrow(),r.getId()));
        }
        var slice = rooms.history(user,PageRequest.of(page-1,20));
        var rows = new ArrayList<Object>();
        for (var r : slice) {
            var row = new LinkedHashMap<String,Object>();
            row.put("room_id",r.getId());
            row.put("motion",motion(r));
            row.put("partner_name",null);
            for (var seat : seats.findByRoomIdOrderByCreatorDesc(r.getId())) {
                if (user.equals(seat.getUserId())) row.put("side",seat.getSide());
                else row.put("partner_name",users.findById(seat.getUserId()).map(UserEntity::getDisplayName).orElse(null));
            }
            row.put("started_at",r.getStartedAt());
            row.put("ended_at",r.getEndedAt());
            row.put("end_reason",r.getEndReason());
            row.put("has_transcript",lines.existsByRoomId(r.getId()));
            var session = sessions.findByRoomId(r.getId());
            row.put("report_status",session
                    .map(s -> feedbackReports.status(r.getId(), user, s.getAnalysisDispatch()))
                    .orElse("UNAVAILABLE"));
            row.put("report_can_retry",session
                    .map(s -> feedbackReports.canRetry(r.getId(), user, s.getAnalysisDispatch()))
                    .orElse(false));
            rows.add(row);
        }
        var result = new LinkedHashMap<String,Object>();
        result.put("debates",rows);
        result.put("next_page",slice.hasNext()?page+1:null);
        return result;
    }
    @Autowired RoomService roomService;

    @GetMapping("/me/progress")
    public Object progress() {
        UUID user = viewer();
        var reports = new LinkedList<Object>();
        var metrics = new LinkedHashMap<String,LinkedList<Object>>();
        for (var name : List.of("words_per_minute","fillers_per_100_words","longest_pause_ms","lexical_diversity"))
            metrics.put(name,new LinkedList<>());
        var kinds = new LinkedHashMap<String,Set<UUID>>();
        for (var room : rooms.ready(user,PageRequest.of(0,5))) {
            var session = sessions.findByRoomId(room.getId()).orElseThrow();
            var data = feedbackReports.read(room.getId(), user)
                    .orElseGet(() -> remote.feedback(session.jobId(),user));
            if (data.isEmpty() || !sessions.findByRoomId(room.getId()).map(s -> s.jobId().equals(session.jobId())).orElse(false)) continue;
            var language = (Map<?,?>)data.get("language");
            reports.addFirst(Map.of("room_id",room.getId(),"ended_at",room.getEndedAt()));
            metrics.forEach((key,values) -> values.addFirst(language.get("metrics") instanceof Map<?,?> m ? m.get(key) : null));
            if (language.get("notes") instanceof List<?> notes)
                for (var note : notes)
                    if (note instanceof Map<?,?> n && n.get("kind") instanceof String kind)
                        kinds.computeIfAbsent(kind,k -> new LinkedHashSet<>()).add(room.getId());
        }
        var recurring = kinds.entrySet().stream().filter(e -> e.getValue().size()>1)
                .sorted((a,b) -> Integer.compare(b.getValue().size(),a.getValue().size())).limit(3)
                .map(e -> Map.of("kind",e.getKey(),"label","Review " + e.getKey().toLowerCase(Locale.ROOT).replace('_',' ') + " in these debates.",
                        "room_ids",e.getValue())).toList();
        return Map.of("reports",reports,"metrics",metrics,"recurring",recurring);
    }
}
