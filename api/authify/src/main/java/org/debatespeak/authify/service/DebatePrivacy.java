package org.debatespeak.authify.service;

import java.util.*;
import org.debatespeak.authify.entity.*;
import org.debatespeak.authify.repository.*;
import org.debatespeak.authify.exception.ApiException;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DebatePrivacy {
    private final RoomRepository rooms;
    private final RoomParticipantRepository seats;
    private final RoomListenerRepository listeners;
    private final TranscriptSegmentRepository lines;
    private final DebateSessionRepository sessions;
    private final AbuseRepository abuse;
    private final PurgeRepository purges;
    private final PrivateAnalysis remote;
    private final RoomService roomService;
    private final FeedbackReportStore feedbackReports;
    private final AfterCommit afterCommit;

    public DebatePrivacy(RoomRepository rooms, RoomParticipantRepository seats, RoomListenerRepository listeners,
            TranscriptSegmentRepository lines,
            DebateSessionRepository sessions, AbuseRepository abuse, PurgeRepository purges,
            PrivateAnalysis remote, RoomService roomService, FeedbackReportStore feedbackReports,
            AfterCommit afterCommit) {
        this.rooms=rooms; this.seats=seats; this.listeners=listeners; this.lines=lines; this.sessions=sessions;
        this.abuse=abuse; this.purges=purges; this.remote=remote; this.roomService=roomService;
        this.feedbackReports=feedbackReports; this.afterCommit=afterCommit;
    }

    /** The audio stops right after the commit, not at the next timed clean-up. */
    private void closeMediaSoon(UUID room) {
        purges.save(new PurgeEntity(room,"media"));
        afterCommit.run(this::cleanup);
    }

    void endByModerator(RoomEntity room) {
        roomService.end(room,"MODERATED",null,java.time.Instant.now());
        closeMediaSoon(room.getId());
    }

    @Transactional
    public void endLiveDebates(UUID user) {
        for (UUID id : rooms.liveRoomsOf(user)) {
            rooms.findLockedById(id).ifPresent(room -> {
                roomService.applyTime(room,java.time.Instant.now());
                if ("LIVE".equals(room.getStatus())) endByModerator(room);
            });
        }
    }

    public void invalidate(DebateSessionEntity session) {
        feedbackReports.deleteByRoomId(session.getRoomId());
        if (session.getAnalysisDispatch() != null) purges.save(new PurgeEntity(session.jobId(),"analysis"));
        session.invalidate(remote.enabled() && session.getAnalysisDispatch()!=null);
    }

    @Transactional
    public void delete(UUID id, UUID user, boolean admin) {
        var room = rooms.findLockedById(id).orElseThrow(() ->
                new ApiException(HttpStatus.NOT_FOUND,"missing","Room unavailable"));
        if (!admin && seats.findByRoomIdAndUserId(id,user).isEmpty())
            throw new ApiException(HttpStatus.FORBIDDEN,"not_participant","Room unavailable");
        if (abuse.existsByRoomIdAndActionIsNull(id))
            throw new ApiException(HttpStatus.CONFLICT,"open_report","Deletion is deferred while a report is open");
        if ("LIVE".equals(room.getStatus())) closeMediaSoon(id);
        sessions.findLockedByRoomId(id).ifPresent(session -> {
            if (session.getAnalysisDispatch()!=null) purges.save(new PurgeEntity(session.jobId(),"analysis"));
            sessions.delete(session);
        });
        feedbackReports.deleteByRoomId(id);
        listeners.deleteByRoomId(id);
        abuse.deleteByRoomId(id);
        lines.deleteByRoomId(id);
        seats.deleteByRoomId(id);
        rooms.delete(room);
    }

    @Transactional
    public void eraseDebates(UUID user) {
        if (hasOpenReportForUser(user))
            throw new ApiException(HttpStatus.CONFLICT,"open_report","Account deletion is deferred while a report is open");
        seats.findByUserId(user).stream().map(RoomParticipantEntity::getRoomId)
                .distinct().sorted().forEach(id -> delete(id,user,false));
    }

    private boolean hasOpenReportForUser(UUID user) {
        return abuse.existsByReporterAndActionIsNull(user) || abuse.existsByReportedAndActionIsNull(user);
    }

    @org.springframework.beans.factory.annotation.Autowired UserRepository users;
    @org.springframework.beans.factory.annotation.Autowired VerificationCodeRepository codes;
    @org.springframework.beans.factory.annotation.Autowired AccountSuspensionRepository suspensions;
    @org.springframework.beans.factory.annotation.Autowired AuthSessionRepository logins;

    @Transactional
    public void purgeUser(UserEntity user) {
        if (user.getDeletedAt()==null)
            throw new ApiException(HttpStatus.CONFLICT,"active_user","No pending deletion");
        UUID id = user.getId();
        eraseDebates(id);
        codes.deleteByEmail(user.getEmail());
        feedbackReports.deleteByUserId(id);
        listeners.deleteByUserId(id);
        suspensions.deleteByUserIdOrAdminId(id,id);
        logins.deleteByUserId(id);
        users.delete(user);
    }

    @Scheduled(fixedDelay=3600000)
    @Transactional
    public void retention() {
        users.findByDeletedAtBefore(java.time.Instant.now().minus(java.time.Duration.ofDays(6)))
                .stream()
                .filter(user -> !hasOpenReportForUser(user.getId()))
                .forEach(this::purgeUser);
    }

    @Scheduled(fixedDelay=5000)
    public void cleanup() {
        for (var purge : purges.findAll(Sort.by(Sort.Direction.DESC,"kind"))) { // Media before analysis.
            try {
                if ("media".equals(purge.getKind())) roomService.closeMedia(purge.getId());
                else remote.delete(purge.getId());
                purges.delete(purge);
            } catch (RuntimeException ex) {
                org.slf4j.LoggerFactory.getLogger(getClass()).warn("Remote deletion deferred ({})",purge.getKind());
            }
        }
    }
}
