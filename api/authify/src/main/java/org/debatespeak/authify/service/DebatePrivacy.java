package org.debatespeak.authify.service;

import java.util.*;
import org.debatespeak.authify.entity.*;
import org.debatespeak.authify.repository.*;
import org.debatespeak.authify.exception.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DebatePrivacy {
    private final RoomRepository rooms;
    private final RoomParticipantRepository seats;
    private final TranscriptSegmentRepository lines;
    private final DebateSessionRepository sessions;
    private final AbuseRepository abuse;
    private final PurgeRepository purges;
    private final PrivateAnalysis remote;
    private final RoomService roomService;

    public DebatePrivacy(RoomRepository rooms, RoomParticipantRepository seats, TranscriptSegmentRepository lines,
            DebateSessionRepository sessions, AbuseRepository abuse, PurgeRepository purges,
            PrivateAnalysis remote, RoomService roomService) {
        this.rooms=rooms; this.seats=seats; this.lines=lines; this.sessions=sessions;
        this.abuse=abuse; this.purges=purges; this.remote=remote; this.roomService=roomService;
    }

    public void invalidate(DebateSessionEntity session) {
        if (session.getAnalysisDispatch() != null) purges.save(new PurgeEntity(session.jobId(),"analysis"));
        session.invalidate(remote.enabled() && session.getAnalysisDispatch()!=null);
    }

    @Transactional
    public void delete(UUID id, UUID user, boolean admin) {
        var room = rooms.findLockedById(id).orElseThrow(() ->
                new ApiException(HttpStatus.NOT_FOUND,"missing","Room unavailable"));
        if (!admin && seats.findByRoomIdAndUserId(id,user).isEmpty())
            throw new ApiException(HttpStatus.FORBIDDEN,"not_participant","Room unavailable");
        if ("LIVE".equals(room.getStatus())) purges.save(new PurgeEntity(id,"media"));
        sessions.findLockedByRoomId(id).ifPresent(session -> {
            if (session.getAnalysisDispatch()!=null) purges.save(new PurgeEntity(session.jobId(),"analysis"));
            sessions.delete(session);
        });
        abuse.deleteByRoomId(id);
        lines.deleteByRoomId(id);
        seats.deleteByRoomId(id);
        rooms.delete(room);
    }

    @Transactional
    public void eraseDebates(UUID user) {
        seats.findByUserId(user).stream().map(RoomParticipantEntity::getRoomId)
                .distinct().sorted().forEach(id -> delete(id,user,false));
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
        suspensions.deleteByUserIdOrAdminId(id,id);
        logins.deleteByUserId(id);
        users.delete(user);
    }

    @Scheduled(fixedDelay=3600000)
    @Transactional
    public void retention() {
        users.findByDeletedAtBefore(java.time.Instant.now().minus(java.time.Duration.ofDays(6)))
                .forEach(this::purgeUser);
    }

    @Scheduled(fixedDelay=5000)
    public void cleanup() {
        for (var purge : purges.findAll()) {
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
