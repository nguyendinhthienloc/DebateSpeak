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
import org.debatespeak.authify.dto.SuspendRequest;
import tools.jackson.databind.ObjectMapper;

@RestController
@RequestMapping("/api/v1")
@Transactional
public class ModerationController {
    @Autowired AuthService auth;
    @Autowired HttpServletRequest request;
    @Autowired TopicRepository topics;
    @Autowired RoomRepository rooms;
    @Autowired UserRepository users;
    @Autowired AbuseRepository abuse;
    @Autowired RoomParticipantRepository seats;
    @Autowired TranscriptSegmentRepository lines;
    @Autowired PurgeRepository purges;
    @Autowired RoomService service;
    @Autowired ObjectMapper json;

    private UserEntity admin() {
        return auth.requireAdmin(request.getHeader("Authorization"));
    }
    private ApiException missing() {
        return new ApiException(HttpStatus.NOT_FOUND,"missing","Item unavailable");
    }
    private ApiException invalid() {
        return new ApiException(HttpStatus.UNPROCESSABLE_ENTITY,"invalid","Check the submitted fields");
    }
    private ApiException conflict() {
        return new ApiException(HttpStatus.CONFLICT,"changed","Refresh before trying again");
    }
    private String required(String value,int max) {
        if (value==null || value.isBlank() || value.codePointCount(0,value.length())>max) throw invalid();
        return value.strip();
    }

    record Topic(String motion,String category,String cefr_level,List<String> vocabulary,Boolean is_active,Long version) {}

    private Object view(TopicEntity t) {
        return Map.of("id",t.getId(),"motion",t.getMotion(),"category",t.getCategory(),
                "cefr_level",t.getCefrLevel(),"vocabulary",json.readTree(t.getVocabulary()),
                "is_active",t.isActive(),"version",t.getRevision());
    }

    @GetMapping("/admin/topics")
    public Object list() {
        admin();
        return Map.of("topics",topics.findAll().stream().map(this::view).toList());
    }

    private Object save(TopicEntity t,Topic body) {
        String text = required(Objects.requireNonNullElse(body.motion(),t.getMotion()),200);
        String group = required(Objects.requireNonNullElse(body.category(),t.getCategory()),80);
        String level = Objects.requireNonNullElse(body.cefr_level(),t.getCefrLevel());
        if (!List.of("A2","B1","B2","C1").contains(level)) throw invalid();
        String words = t.getVocabulary();
        if (body.vocabulary()!=null) {
            if (body.vocabulary().size()>10) throw invalid();
            words = json.writeValueAsString(body.vocabulary().stream().map(w -> required(w,60)).toList());
        }
        if (!text.equals(t.getMotion()))
            for (var room : rooms.findByTopicId(t.getId()))
                if (room.getOriginalMotion()==null) room.setOriginalMotion(t.getMotion());
        t.update(text,group,level,Objects.requireNonNullElse(body.is_active(),t.isActive()),words);
        return view(topics.save(t));
    }

    @PostMapping("/topics")
    @ResponseStatus(HttpStatus.CREATED)
    public Object create(@RequestBody Topic body) {
        admin();
        return save(new TopicEntity(UUID.randomUUID().toString(),"","",""),body);
    }

    @PatchMapping("/topics/{id}")
    public Object update(@PathVariable String id,@RequestBody Topic body) {
        admin();
        var topic = topics.findLockedById(id).orElseThrow(this::missing);
        if (body.version()==null) throw invalid();
        if (topic.getRevision()!=body.version()) throw conflict();
        return save(topic,body);
    }

    @DeleteMapping("/topics/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void retire(@PathVariable String id) {
        admin();
        save(topics.findLockedById(id).orElseThrow(this::missing),new Topic(null,null,null,null,false,null));
    }

    @Autowired DebatePrivacy privacy;

    @GetMapping("/admin/deletion-requests")
    public Object requests() {
        admin();
        return Map.of("requests",users.findByDeletedAtBefore(Instant.now()).stream()
                .map(u -> Map.of("user_id",u.getId(),"requested_at",u.getDeletedAt())).toList());
    }

    @DeleteMapping("/admin/deletion-requests/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void process(@PathVariable UUID id) {
        admin();
        privacy.purgeUser(users.findById(id).orElseThrow(this::missing));
    }

    record Complaint(String reason,String note) {}
    @PostMapping("/rooms/{id}/reports")
    public Object report(@PathVariable UUID id,@RequestBody Complaint body) {
        UUID user = auth.requireCurrentUser(request.getHeader("Authorization")).getId();
        var room = rooms.findLockedById(id).orElseThrow(this::missing);
        if (seats.findByRoomIdAndUserId(id,user).isEmpty()) throw missing();
        if (!List.of("LIVE","ENDED").contains(room.getStatus())) throw conflict();
        String note = Objects.requireNonNullElse(body.note(),"").strip();
        if (!List.of("HARASSMENT","HATE","SEXUAL","OTHER").contains(required(body.reason(),20)) || note.length()>500)
            throw invalid();
        var existing = abuse.findByRoomIdAndReporterAndActionIsNull(id,user);
        if (existing.isPresent()) {
            var old = existing.get();
            if (old.reason.equals(body.reason()) && old.note.equals(note)) return Map.of("id",old.id);
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,"pending","Report already pending");
        }
        var item = new AbuseEntity();
        item.id = UUID.randomUUID();
        item.roomId = id;
        item.reporter = user;
        item.reported = seats.findByRoomIdOrderByCreatorDesc(id).stream().map(RoomParticipantEntity::getUserId)
                .filter(u -> !u.equals(user)).findFirst().orElseThrow(this::missing);
        item.reason = body.reason();
        item.note = note;
        item.createdAt = Instant.now();
        item.lastSeq = lines.maxSeq(id);
        return Map.of("id",abuse.save(item).id);
    }

    private String name(UUID id) {
        return users.findById(id).map(UserEntity::getDisplayName).orElse("Deleted user");
    }
    private Map<String,Object> row(AbuseEntity item) {
        var room = rooms.findById(item.roomId).orElseThrow(this::missing);
        var data = new LinkedHashMap<String,Object>();
        data.put("id",item.id);
        data.put("created_at",item.createdAt);
        data.put("reason",item.reason);
        data.put("motion",room.getOriginalMotion()!=null ? room.getOriginalMotion() :
                topics.findById(room.getTopicId()).orElseThrow().getMotion());
        data.put("room_live","LIVE".equals(room.getStatus()));
        data.put("reported_name",name(item.reported));
        data.put("reporter_name",name(item.reporter));
        return data;
    }

    @GetMapping("/admin/reports")
    public Object queue() {
        admin();
        return Map.of("reports",abuse.queue(PageRequest.of(0,50)).stream().map(this::row).toList());
    }

    @GetMapping("/admin/reports/{id}")
    public Object detail(@PathVariable UUID id) {
        UUID user = admin().getId();
        var item = abuse.findById(id).orElseThrow(this::missing);
        var data = row(item);
        data.put("note",item.note);
        data.put("own_debate",user.equals(item.reporter)||user.equals(item.reported));
        var context = lines.findByRoomIdOrderByAtMsAscSeqAsc(item.roomId).stream()
                .filter(l -> l.getSeq()<=item.lastSeq).toList();
        data.put("context",context.stream().skip(Math.max(0,context.size()-10))
                .map(l -> Map.of("name",name(l.getUserId()),"text",l.getText())).toList());
        return data;
    }

    record Decision(String action,String reason) {}
    @PostMapping("/admin/reports/{id}/resolve")
    public Object resolve(@PathVariable UUID id,@RequestBody Decision decision) {
        var user = admin();
        var roomId = abuse.roomOf(id).orElseThrow(this::missing);
        var room = rooms.findLockedById(roomId).orElseThrow(this::missing);
        var item = abuse.findLockedById(id).orElseThrow(this::missing);
        if (user.getId().equals(item.reporter)||user.getId().equals(item.reported))
            throw new ApiException(HttpStatus.FORBIDDEN,"own_debate","Another moderator must decide");
        if (item.action!=null) throw conflict();
        item.action = required(decision.action(),25);
        item.decision = required(decision.reason(),500);
        item.moderator = user.getId();
        item.decidedAt = Instant.now();
        switch (item.action) {
            case "SUSPEND" -> auth.suspendUser(user,item.reported,new SuspendRequest(item.decision));
            case "END_DEBATE" -> { if (!"LIVE".equals(room.getStatus())) throw conflict(); }
            case "DISMISS" -> { return Map.of("status","resolved"); }
            default -> throw invalid();
        }
        if ("LIVE".equals(room.getStatus())) {
            service.end(room,"MODERATED",null,item.decidedAt);
            purges.save(new PurgeEntity(roomId,"media"));
        }
        return Map.of("status","resolved");
    }
}
