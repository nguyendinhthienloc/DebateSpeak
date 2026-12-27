package org.debatespeak.authify.service;

import tools.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import org.debatespeak.authify.dto.RoomRequests;
import org.debatespeak.authify.dto.RoomResponses;
import org.debatespeak.authify.entity.*;
import org.debatespeak.authify.exception.ApiException;
import org.debatespeak.authify.repository.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

@Service
public class RoomService {
    private static final Set<String> FORMATS = Set.of("FREE_FLOW", "TIMED_TURNS");
    private static final Set<String> SIDES = Set.of("FOR", "AGAINST", "RANDOM");
    private static final Set<Integer> DURATIONS = Set.of(5, 10, 15, 20);
    private static final char[] CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789".toCharArray();

    private final TopicRepository topics;
    private final RoomRepository rooms;
    private final RoomParticipantRepository participants;
    private final DebateSessionRepository sessions;
    private final TranscriptSegmentRepository segments;
    private final UserRepository users;
    private final RoomListenerRepository listeners;
    private final FeedbackReportStore feedbackReports;
    private final ObjectMapper objectMapper;
    private final TranscriptionService speech;
    private final AfterCommit afterCommit;
    private final TransactionTemplate ownTransaction;
    private final SecureRandom random = new SecureRandom();

    @Value("${app.livekit.url:}")
    private String liveKitUrl;

    @Value("${app.livekit.api-key:}")
    private String liveKitKey;

    @Value("${app.livekit.api-secret:}")
    private String liveKitSecret;

    @Value("${app.analysis-url:}") private String analysisUrl;
    @Value("${app.analysis-token:}") private String analysisToken;

    public RoomService(
            TopicRepository topics,
            RoomRepository rooms,
            RoomParticipantRepository participants,
            DebateSessionRepository sessions,
            TranscriptSegmentRepository segments,
            UserRepository users,
            RoomListenerRepository listeners,
            FeedbackReportStore feedbackReports,
            ObjectMapper objectMapper,
            TranscriptionService speech,
            AfterCommit afterCommit,
            PlatformTransactionManager transactions
    ) {
        this.topics = topics;
        this.rooms = rooms;
        this.participants = participants;
        this.sessions = sessions;
        this.segments = segments;
        this.users = users;
        this.listeners = listeners;
        this.feedbackReports = feedbackReports;
        this.objectMapper = objectMapper;
        this.speech = speech;
        this.afterCommit = afterCommit;
        this.ownTransaction = new TransactionTemplate(transactions);
        this.ownTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    @PostConstruct
    void seedTopics() {
        if (topics.count() != 0) {
            return;
        }
        topics.saveAll(List.of(
                new TopicEntity("topic-1", "Cities should ban private cars from the centre", "Society", "B1"),
                new TopicEntity("topic-2", "Schools should start later in the morning", "Education", "A2"),
                new TopicEntity("topic-3", "Social media does more harm than good", "Technology", "B1"),
                new TopicEntity("topic-4", "University education should be free", "Education", "B2"),
                new TopicEntity("topic-5", "Governments should limit fast fashion", "Environment", "B2"),
                new TopicEntity("topic-6", "AI should be used in classrooms", "Technology", "B1"),
                new TopicEntity("topic-7", "Public transport should be free", "Society", "A2"),
                new TopicEntity("topic-8", "Voting should be compulsory", "Politics", "C1")
        ));
    }

    public RoomResponses.Topics listTopics() {
        return new RoomResponses.Topics(
                topics.findAll().stream().filter(TopicEntity::isActive)
                        .map(t -> new RoomResponses.Topic(t.getId(), t.getMotion(), t.getCategory(), t.getCefrLevel(), Arrays.asList(objectMapper.readValue(t.getVocabulary(),String[].class))))
                        .toList()
        );
    }

    @Transactional
    public RoomResponses.Snapshot create(UserEntity user, RoomRequests.Create request) {
        if (request == null || request.topic_id() == null || request.format() == null
                || request.side() == null || request.duration_minutes() == null) {
            throw validation("room_request");
        }
        TopicEntity topic = topics.findLockedById(request.topic_id()).filter(TopicEntity::isActive)
                .orElseThrow(() -> validation("topic_id"));
        String format = request.format().trim().toUpperCase();
        String side = request.side().trim().toUpperCase();
        if (!FORMATS.contains(format)) {
            throw validation("format");
        }
        if (!SIDES.contains(side)) {
            throw validation("side");
        }
        if (!DURATIONS.contains(request.duration_minutes())) {
            throw validation("duration_minutes");
        }

        Instant now = Instant.now();
        RoomEntity room = new RoomEntity();
        room.setId(UUID.randomUUID());
        room.setCode(nextCode());
        room.setStatus("LOBBY");
        room.setTopicId(topic.getId());
        room.setOriginalMotion(topic.getMotion());
        room.setFormat(format);
        room.setDurationSeconds("TIMED_TURNS".equals(format) ? 390 : request.duration_minutes() * 60);
        room.setCreatorId(user.getId());
        room.setCreatorSide(side);
        room.setExpiresAt(now.plusSeconds(1800));
        rooms.save(room);

        RoomParticipantEntity participant = new RoomParticipantEntity();
        participant.setId(UUID.randomUUID());
        participant.setRoomId(room.getId());
        participant.setUserId(user.getId());
        participant.setCreator(true);
        participant.setReady(false);
        participants.save(participant);

        return snapshot(room, now, user.getId());
    }

    @Transactional(noRollbackFor = RoomExpiredException.class)
    public RoomResponses.Preview lookup(UserEntity user, String rawCode) {
        RoomEntity room = rooms.findLockedByCode(normalizeCode(rawCode))
                .orElseThrow(() -> missing("room_not_found"));
        applyTime(room, Instant.now());
        List<RoomParticipantEntity> seats = participants.findByRoomIdOrderByCreatorDesc(room.getId());
        boolean seated = seats.stream().anyMatch(p -> p.getUserId().equals(user.getId()));
        if (!Set.of("LOBBY", "READY").contains(room.getStatus()) && !(seated && "LIVE".equals(room.getStatus()))) {
            if ("EXPIRED".equals(room.getEndReason())) {
                throw expiredRoom();
            }
            throw missing("room_not_found");
        }
        if (seated) {
            return new RoomResponses.Preview(
                    room.getId(),
                    room.getOriginalMotion() == null ? topic(room).getMotion() : room.getOriginalMotion(),
                    creator(room, seats).getDisplayName(),
                    room.getFormat(),
                    room.getDurationSeconds(),
                    stanceMode(room)
            );
        }
        if (seats.size() >= 2) {
            throw conflict("room_full");
        }
        return new RoomResponses.Preview(
                null,
                room.getOriginalMotion() == null ? topic(room).getMotion() : room.getOriginalMotion(),
                creator(room, seats).getDisplayName(),
                room.getFormat(),
                room.getDurationSeconds(),
                stanceMode(room)
        );
    }

    @Transactional(noRollbackFor = RoomExpiredException.class)
    public RoomResponses.Snapshot join(UserEntity user, String rawCode) {
        RoomEntity room = rooms.findLockedByCode(normalizeCode(rawCode))
                .orElseThrow(() -> missing("room_not_found"));
        Instant now = Instant.now();
        applyTime(room, now);
        if ("CANCELLED".equals(room.getStatus()) && "EXPIRED".equals(room.getEndReason())) {
            throw expiredRoom();
        }
        if (!"LOBBY".equals(room.getStatus())) {
            throw conflict("room_unavailable");
        }

        List<RoomParticipantEntity> seats = participants.findByRoomIdOrderByCreatorDesc(room.getId());
        if (seats.stream().anyMatch(p -> p.getUserId().equals(user.getId()))) {
            return snapshot(room, now, user.getId());
        }
        if (seats.size() >= 2) {
            throw conflict("room_full");
        }

        RoomParticipantEntity guest = new RoomParticipantEntity();
        guest.setId(UUID.randomUUID());
        guest.setRoomId(room.getId());
        guest.setUserId(user.getId());
        guest.setCreator(false);
        guest.setReady(false);
        participants.save(guest);
        listeners.findByRoomIdAndUserId(room.getId(), user.getId()).ifPresent(listener -> {
            listener.setActive(false);
            listener.setMediaRemovalPending(false);
            listeners.save(listener);
        });

        RoomParticipantEntity host = seats.stream()
                .filter(RoomParticipantEntity::isCreator)
                .findFirst()
                .orElseThrow();
        String hostSide = room.getCreatorSide();
        if ("RANDOM".equals(hostSide)) {
            hostSide = random.nextBoolean() ? "FOR" : "AGAINST";
        }
        host.setSide(hostSide);
        guest.setSide(opposite(hostSide));
        participants.save(host);
        participants.save(guest);

        room.setStatus("READY");
        rooms.save(room);
        return snapshot(room, now, user.getId());
    }

    @Transactional(noRollbackFor = ApiException.class)
    public RoomResponses.Snapshot get(UserEntity user, UUID id) {
        RoomEntity room = locked(id);
        Instant now = Instant.now();
        applyTime(room, now);
        if (participants.findByRoomIdAndUserId(id, user.getId()).isPresent()) {
            return snapshot(room, now, user.getId());
        }
        listeners.findByRoomIdAndUserId(id, user.getId())
                .orElseThrow(() -> new ApiException(HttpStatus.FORBIDDEN, "not_participant", "Room is not available"));
        return snapshot(room, now, user.getId(), "LISTENER");
    }

    @Transactional
    public RoomResponses.Snapshot cancel(UserEntity user, UUID id) {
        RoomEntity room = locked(id);
        Instant now = Instant.now();
        applyTime(room, now);
        if (!user.getId().equals(room.getCreatorId())
                || !("LOBBY".equals(room.getStatus()) || "READY".equals(room.getStatus()))) {
            throw conflict("invalid_room_state");
        }
        end(room, "CANCELLED", null, now);
        return snapshot(room, now, user.getId());
    }

    @Transactional
    public RoomResponses.Snapshot leave(UserEntity user, UUID id) {
        RoomEntity room = locked(id);
        Instant now = Instant.now();
        applyTime(room, now);
        RoomParticipantEntity seat = requireSeat(room, user);
        if (!("LOBBY".equals(room.getStatus()) || "READY".equals(room.getStatus()))) {
            throw conflict("invalid_room_state");
        }
        if (seat.isCreator()) {
            end(room, "CANCELLED", null, now);
        } else {
            participants.delete(seat);
            participants.findByRoomIdOrderByCreatorDesc(id).forEach(p -> {
                p.setReady(false);
                p.setInput(null);
                p.setSide(null);
                p.setAudienceConsent(null);
                participants.save(p);
            });
            room.setStatus("LOBBY");
            room.setExpiresAt(now.plusSeconds(1800));
            rooms.save(room);
        }
        return snapshot(room, now, user.getId());
    }

    @Transactional
    public RoomResponses.Snapshot ready(UserEntity user, UUID id, RoomRequests.Ready request) {
        if (request == null || !request.consent()) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "consent_required", "Consent is required");
        }
        String input = request.input() == null ? "" : request.input().trim().toUpperCase();
        if (!Set.of("VOICE", "TYPE").contains(input)) {
            throw validation("input");
        }

        RoomEntity room = locked(id);
        Instant now = Instant.now();
        applyTime(room, now);
        RoomParticipantEntity seat = requireSeat(room, user);
        if (!"READY".equals(room.getStatus())) {
            throw conflict("invalid_room_state");
        }
        seat.setReady(true);
        seat.setInput(input);
        participants.save(seat);

        List<RoomParticipantEntity> all = participants.findByRoomIdOrderByCreatorDesc(id);
        if (all.size() == 2 && all.stream().allMatch(RoomParticipantEntity::isReady)) {
            // Someone may have been suspended after they pressed Ready.
            if (all.stream().anyMatch(p -> users.findById(p.getUserId()).map(UserEntity::isSuspended).orElse(true))) {
                throw conflict("invalid_room_state");
            }
            room.setStatus("LIVE");
            room.setStartedAt(now.plusSeconds(3));
            rooms.save(room);
            if (!hasDualAudienceConsent(room)) {
                deactivateListeners(room, false);
            }
            if (!sessions.existsByRoomId(id)) {
                DebateSessionEntity session = new DebateSessionEntity();
                session.setId(UUID.randomUUID());
                session.setRoomId(id);
                session.setCreatedAt(now);
                sessions.save(session);
            }
        }
        return snapshot(room, now, user.getId());
    }

    @Transactional
    public RoomResponses.Snapshot unready(UserEntity user, UUID id) {
        RoomEntity room = locked(id);
        Instant now = Instant.now();
        applyTime(room, now);
        RoomParticipantEntity seat = requireSeat(room, user);
        if (!"READY".equals(room.getStatus())) {
            throw conflict("invalid_room_state");
        }
        seat.setReady(false);
        seat.setInput(null);
        participants.save(seat);
        return snapshot(room, now, user.getId());
    }

    @Transactional
    public RoomResponses.Snapshot end(UserEntity user, UUID id, RoomRequests.End request) {
        RoomEntity room = locked(id);
        Instant now = Instant.now();
        applyTime(room, now);
        requireSeat(room, user);
        if (!"LIVE".equals(room.getStatus())) {
            throw conflict("invalid_room_state");
        }
        if (request == null || !Set.of("MANUAL", "DISCONNECT", "CONCEDED").contains(request.reason())) {
            throw validation("reason");
        }
        end(room, request.reason(), "DISCONNECT".equals(request.reason()) ? null : user.getId(), now);
        return snapshot(room, now, user.getId());
    }

    @Transactional
    public RoomResponses.Snapshot extension(UserEntity user, UUID id, RoomRequests.Extension request) {
        RoomEntity room = locked(id);
        Instant now = Instant.now();
        applyTime(room, now);
        requireSeat(room, user);
        expireExtension(room, now);
        if (!"LIVE".equals(room.getStatus()) || !"FREE_FLOW".equals(room.getFormat())
                || room.getStartedAt() == null) {
            throw conflict("extension_unavailable");
        }
        String action = request == null || request.action() == null ? "" : request.action().trim().toUpperCase();
        if ("REQUEST".equals(action)) {
            Instant endsAt = room.getStartedAt().plusSeconds(room.getDurationSeconds());
            if (now.isBefore(room.getStartedAt()) || !now.isBefore(endsAt.minusSeconds(15))
                    || room.getExtensionStatus() != null) {
                throw conflict("extension_unavailable");
            }
            room.setExtensionRequestedBy(user.getId());
            room.setExtensionStatus("PENDING");
            room.setExtensionExpiresAt(now.plusSeconds(20));
            return snapshot(room, now, user.getId());
        }
        if (!Set.of("ACCEPT", "DECLINE").contains(action)
                || !"PENDING".equals(room.getExtensionStatus())
                || room.getExtensionExpiresAt() == null
                || !room.getExtensionExpiresAt().isAfter(now)
                || user.getId().equals(room.getExtensionRequestedBy())) {
            throw conflict("extension_unavailable");
        }
        if ("ACCEPT".equals(action)) {
            room.setDurationSeconds(room.getDurationSeconds() + 120);
            room.setExtensionStatus("ACCEPTED");
        } else {
            room.setExtensionStatus("DECLINED");
        }
        return snapshot(room, now, user.getId());
    }

    @Transactional(noRollbackFor = ApiException.class)
    public RoomResponses.Snapshot audience(UserEntity user, UUID id, RoomRequests.Audience request) {
        RoomEntity room = locked(id);
        Instant now = Instant.now();
        applyTime(room, now);
        requireSeat(room, user);
        if (!user.getId().equals(room.getCreatorId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "not_creator", "Only the creator can manage the audience");
        }
        if (request == null) {
            throw validation("audience");
        }
        if (!Set.of("LOBBY", "READY").contains(room.getStatus())) {
            throw conflict("audience_unavailable");
        }
        if (request.allowed() && !room.isAudienceAllowed()) {
            room.setAudienceAllowed(true);
            room.setAudienceStoppedBy(null);
            room.setAudienceCode(nextAudienceCode());
        } else if (!request.allowed()) {
            room.setAudienceAllowed(false);
            room.setAudienceCode(null);
            deactivateListeners(room, false);
        }
        rooms.save(room);
        return snapshot(room, now, user.getId());
    }

    @Transactional(noRollbackFor = ApiException.class)
    public RoomResponses.Snapshot audienceConsent(
            UserEntity user, UUID id, RoomRequests.AudienceConsent request
    ) {
        RoomEntity room = locked(id);
        Instant now = Instant.now();
        applyTime(room, now);
        RoomParticipantEntity seat = requireSeat(room, user);
        if (request == null || request.consent() == null) {
            throw validation("consent");
        }
        if (!Set.of("LOBBY", "READY", "LIVE").contains(room.getStatus())
                || (request.consent() && !"READY".equals(room.getStatus()))
                || (request.consent() && room.getAudienceStoppedBy() != null)) {
            throw conflict("audience_consent_unavailable");
        }
        seat.setAudienceConsent(request.consent());
        participants.save(seat);
        if (!request.consent() && "LIVE".equals(room.getStatus())
                && room.getAudienceStoppedBy() == null) {
            room.setAudienceAllowed(false);
            room.setAudienceStoppedBy(user.getId());
            rooms.save(room);
            deactivateListeners(room, true);
        }
        return snapshot(room, now, user.getId());
    }

    @Transactional(noRollbackFor = ApiException.class)
    public RoomResponses.WatchPreview watchLookup(UserEntity user, String rawCode) {
        RoomEntity room = rooms.findLockedByAudienceCode(normalizeCode(rawCode))
                .orElseThrow(() -> missing("audience_not_found"));
        Instant now = Instant.now();
        applyTime(room, now);
        if (room.getAudienceCode() == null) {
            throw missing("audience_not_found");
        }
        List<RoomParticipantEntity> seats = participants.findByRoomIdOrderByCreatorDesc(room.getId());
        UUID roomId = seats.stream().anyMatch(seat -> seat.getUserId().equals(user.getId()))
                ? room.getId() : null;
        String state;
        if (!room.isAudienceAllowed() || room.getAudienceStoppedBy() != null
                || !Set.of("LOBBY", "READY", "LIVE").contains(room.getStatus())) {
            state = "CLOSED";
        } else if ("LIVE".equals(room.getStatus()) && !hasDualAudienceConsent(room)) {
            state = "CLOSED";
        } else if (listeners.countByRoomIdAndActiveTrue(room.getId()) >= 5) {
            state = "FULL";
        } else {
            state = "OPEN";
        }
        List<String> debaters = seats.stream()
                .map(seat -> users.findById(seat.getUserId()).orElseThrow().getDisplayName())
                .toList();
        return new RoomResponses.WatchPreview(
                roomId,
                room.getOriginalMotion() == null ? topic(room).getMotion() : room.getOriginalMotion(),
                room.getFormat(),
                room.getDurationSeconds(),
                debaters,
                state
        );
    }

    @Transactional(noRollbackFor = ApiException.class)
    public RoomResponses.Snapshot watch(UserEntity user, String rawCode) {
        RoomEntity room = rooms.findLockedByAudienceCode(normalizeCode(rawCode))
                .orElseThrow(() -> missing("audience_not_found"));
        Instant now = Instant.now();
        applyTime(room, now);
        if (room.getAudienceCode() == null) {
            throw missing("audience_not_found");
        }
        if (participants.findByRoomIdAndUserId(room.getId(), user.getId()).isPresent()) {
            return snapshot(room, now, user.getId());
        }
        if (!room.isAudienceAllowed() || room.getAudienceStoppedBy() != null
                || !Set.of("LOBBY", "READY", "LIVE").contains(room.getStatus())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "audience_closed", "Audience access is unavailable");
        }
        if ("LIVE".equals(room.getStatus()) && !hasDualAudienceConsent(room)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "audience_consent_required", "Both debaters must consent");
        }
        RoomListenerEntity listener = listeners.findByRoomIdAndUserId(room.getId(), user.getId())
                .orElseGet(() -> {
                    RoomListenerEntity created = new RoomListenerEntity();
                    created.setId(UUID.randomUUID());
                    created.setRoomId(room.getId());
                    created.setUserId(user.getId());
                    return created;
                });
        if (!listener.isActive() && listeners.countByRoomIdAndActiveTrue(room.getId()) >= 5) {
            throw conflict("audience_full");
        }
        listener.setJoinedAt(now);
        listener.setActive(true);
        listener.setMediaRemovalPending(false);
        listeners.save(listener);
        return snapshot(room, now, user.getId(), "LISTENER");
    }

    @Transactional
    public RoomResponses.Turn turn(UserEntity user, UUID id, RoomRequests.Turn request) {
        RoomEntity room = locked(id);
        Instant now = Instant.now();
        applyTime(room, now);
        requireSeat(room, user);
        if (!"LIVE".equals(room.getStatus())) {
            throw conflict("invalid_room_state");
        }
        String text = request == null || request.text() == null ? "" : request.text().trim();
        if (text.isEmpty() || text.codePointCount(0, text.length()) > 500) {
            throw new ApiException(
                    HttpStatus.UNPROCESSABLE_ENTITY,
                    "invalid_turn",
                    "Text must be 1 to 500 characters"
            );
        }

        TranscriptSegmentEntity segment = new TranscriptSegmentEntity();
        segment.setId(UUID.randomUUID());
        segment.setRoomId(id);
        segment.setUserId(user.getId());
        segment.setSeq(segments.maxSeq(id) + 1);
        segment.setText(text);
        segment.setSource("TYPED");
        segment.setAtMs(Math.max(0, now.toEpochMilli() - room.getStartedAt().toEpochMilli()));
        segments.save(segment);

        return new RoomResponses.Turn(segment.getSeq(), user.getId(), text, segment.getAtMs());
    }

    @Transactional(noRollbackFor = ApiException.class)
    public RoomResponses.Turns turns(UserEntity user, UUID id, long after) {
        RoomEntity room = locked(id);
        Instant now = Instant.now();
        applyTime(room, now);
        if (participants.findByRoomIdAndUserId(id, user.getId()).isEmpty()) {
            RoomListenerEntity listener = activeListener(room, user);
            if (!"LIVE".equals(room.getStatus()) || !hasDualAudienceConsent(room)
                    || !room.isAudienceAllowed() || room.getAudienceStoppedBy() != null
                    || listener.isMediaRemovalPending()) {
                throw new ApiException(HttpStatus.FORBIDDEN, "audience_unavailable", "Audience access is unavailable");
            }
        }
        return new RoomResponses.Turns(
                segments.findByRoomIdAndSourceAndSeqGreaterThanOrderBySeqAsc(id, "TYPED", Math.max(0, after)).stream()
                        .map(s -> new RoomResponses.Turn(s.getSeq(), s.getUserId(), s.getText(), s.getAtMs()))
                        .toList()
        );
    }

    @Transactional(noRollbackFor = ApiException.class)
    public RoomResponses.LiveKit token(UserEntity user, UUID id) {
        RoomEntity room = locked(id);
        Instant now = Instant.now();
        applyTime(room, now);
        RoomParticipantEntity seat = participants.findByRoomIdAndUserId(id, user.getId()).orElse(null);
        if (seat == null) {
            RoomListenerEntity listener = activeListener(room, user);
            if (!"LIVE".equals(room.getStatus()) || !hasDualAudienceConsent(room) || !room.isAudienceAllowed()
                    || room.getAudienceStoppedBy() != null || listener.isMediaRemovalPending()) {
                throw new ApiException(HttpStatus.FORBIDDEN, "audience_unavailable", "Audience access is unavailable");
            }
        } else if (!"LIVE".equals(room.getStatus())) {
            throw conflict("room_not_live");
        }
        if (liveKitUrl == null || liveKitUrl.isBlank()
                || liveKitKey == null || liveKitKey.isBlank()
                || liveKitSecret == null || liveKitSecret.isBlank()) {
            throw new ApiException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "livekit_unconfigured",
                    "LiveKit is not configured"
            );
        }
        return new RoomResponses.LiveKit(liveKitToken(room, user, seat, now), liveKitUrl);
    }

    private RoomEntity locked(UUID id) {
        return rooms.findLockedById(id).orElseThrow(() -> missing("room_not_found"));
    }

    private TopicEntity topic(RoomEntity r) {
        return topics.findById(r.getTopicId())
                .orElseThrow(() -> new ApiException(
                        HttpStatus.INTERNAL_SERVER_ERROR,
                        "topic_missing",
                        "Room topic is unavailable"
                ));
    }

    private RoomParticipantEntity requireSeat(RoomEntity r, UserEntity u) {
        return participants.findByRoomIdAndUserId(r.getId(), u.getId())
                .orElseThrow(() -> new ApiException(HttpStatus.FORBIDDEN, "not_participant", "Room is not available"));
    }

    private RoomListenerEntity activeListener(RoomEntity room, UserEntity user) {
        return listeners.findByRoomIdAndUserId(room.getId(), user.getId())
                .filter(RoomListenerEntity::isActive)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.FORBIDDEN, "not_participant", "Room is not available"));
    }

    private boolean hasDualAudienceConsent(RoomEntity room) {
        List<RoomParticipantEntity> seats = participants.findByRoomIdOrderByCreatorDesc(room.getId());
        return seats.size() == 2 && seats.stream().allMatch(seat -> Boolean.TRUE.equals(seat.getAudienceConsent()));
    }

    /** The room lock is held here, so LiveKit is called only after the commit. */
    private void deactivateListeners(RoomEntity room, boolean removeMedia) {
        boolean mediaConfigured = liveKitUrl != null && !liveKitUrl.isBlank()
                && liveKitKey != null && !liveKitKey.isBlank()
                && liveKitSecret != null && !liveKitSecret.isBlank();
        List<RoomListenerEntity> active = listeners.findByRoomIdAndActiveTrueOrderByJoinedAtAsc(room.getId());
        for (RoomListenerEntity listener : active) {
            listener.setActive(false);
            listener.setMediaRemovalPending(removeMedia && mediaConfigured);
            if (removeMedia && mediaConfigured) listener.setRemovedAt(Instant.now());
            listeners.save(listener);
        }
        if (removeMedia && mediaConfigured && !active.isEmpty()) afterCommit.run(this::reconcileAudienceRemovals);
    }

    @Scheduled(fixedDelay = 5000)
    public void reconcileAudienceRemovals() {
        for (RoomListenerEntity listener : listeners.findByMediaRemovalPendingTrue()) {
            if (removeLiveKitListener(listener.getRoomId(), listener.getUserId())) {
                listeners.mediaRemoved(listener.getId());
            }
        }
    }

    /** Removal does not cancel a LiveKit token, so keep a removed listener out until every token has expired. */
    @Scheduled(fixedDelay = 5000)
    public void recheckRemovedListeners() {
        Instant since = Instant.now().minusSeconds(LISTENER_TOKEN_LIFETIME_SECONDS);
        for (RoomListenerEntity listener
                : listeners.findByActiveFalseAndMediaRemovalPendingFalseAndRemovedAtAfter(since)) {
            if (rooms.findById(listener.getRoomId()).filter(room -> "LIVE".equals(room.getStatus())).isPresent()) {
                removeLiveKitListener(listener.getRoomId(), listener.getUserId());
            }
        }
    }

    private UserEntity creator(RoomEntity r, List<RoomParticipantEntity> ps) {
        UUID id = ps.stream()
                .filter(RoomParticipantEntity::isCreator)
                .findFirst()
                .orElseThrow()
                .getUserId();
        return users.findById(id).orElseThrow();
    }

    private RoomResponses.Snapshot snapshot(RoomEntity r, Instant now, UUID viewerId) {
        return snapshot(r, now, viewerId, null);
    }

    private RoomResponses.Snapshot snapshot(RoomEntity r, Instant now, UUID viewerId, String viewer) {
        List<RoomParticipantEntity> seats = participants.findByRoomIdOrderByCreatorDesc(r.getId());
        List<RoomResponses.Participant> ps = seats.stream()
                .map(p -> {
                    UserEntity u = users.findById(p.getUserId()).orElseThrow();
                    return new RoomResponses.Participant(
                            p.getUserId(),
                            u.getDisplayName(),
                            p.getSide(),
                            p.isCreator(),
                            p.isReady(),
                            p.getInput()
                    );
                })
                .toList();
        Map<String, Boolean> consent = new LinkedHashMap<>();
        String captions = "LISTENER".equals(viewer) && !"LIVE".equals(r.getStatus())
                ? null : speech.captionAvailability(r, now);
        if (!"LISTENER".equals(viewer)) {
            if ("LIVE".equals(r.getStatus())) {
                seats.forEach(seat -> consent.put(seat.getUserId().toString(), seat.getAudienceConsent()));
            } else {
                seats.stream().filter(seat -> seat.getUserId().equals(viewerId)).findFirst()
                        .ifPresent(seat -> consent.put(viewerId.toString(), seat.getAudienceConsent()));
            }
        }
        RoomResponses.Audience audience = new RoomResponses.Audience(
                r.isAudienceAllowed(),
                "LISTENER".equals(viewer) || !r.isAudienceAllowed() || r.getAudienceStoppedBy() != null
                        ? null : r.getAudienceCode(),
                5,
                consent,
                r.getAudienceStoppedBy(),
                listeners.findByRoomIdAndActiveTrueOrderByJoinedAtAsc(r.getId()).stream()
                        .map(listener -> {
                            UserEntity listenerUser = users.findById(listener.getUserId()).orElseThrow();
                            return new RoomResponses.Listener(listener.getUserId(), listenerUser.getDisplayName());
                        })
                        .toList()
        );
        String reportStatus = null;
        Boolean reportCanRetry = null;
        if ("ENDED".equals(r.getStatus()) && viewerId != null && !"LISTENER".equals(viewer)) {
            var session = sessions.findByRoomId(r.getId());
            reportStatus = session
                    .map(s -> feedbackReports.status(r.getId(), viewerId, s.getAnalysisDispatch()))
                    .orElse("UNAVAILABLE");
            reportCanRetry = session
                    .map(s -> feedbackReports.canRetry(r.getId(), viewerId, s.getAnalysisDispatch()))
                    .orElse(false);
        }
        return new RoomResponses.Snapshot(
                r.getId(),
                "LISTENER".equals(viewer) ? null : r.getCode(),
                r.getStatus(),
                r.getOriginalMotion() == null ? topic(r).getMotion() : r.getOriginalMotion(),
                r.getFormat(),
                r.getDurationSeconds(),
                r.getExpiresAt(),
                r.getStartedAt(),
                r.getEndedAt(),
                r.getEndReason(),
                r.getEndedBy(),
                now,
                ps,
                !"LISTENER".equals(viewer) && "ENDED".equals(r.getStatus()) && segments.existsByRoomId(r.getId()),
                captions,
                reportStatus,
                reportCanRetry,
                !"LISTENER".equals(viewer) && Set.of("LIVE", "ENDED").contains(r.getStatus()),
                extensionSnapshot(r, now),
                audience,
                viewer
        );
    }

    /** Time limits must also work when nobody has the room open. */
    @Scheduled(fixedDelay = 15000, initialDelay = 15000)
    public void closeOverdueRooms() {
        Instant now = Instant.now();
        for (RoomEntity room : rooms.findByStatusIn(List.of("LOBBY", "LIVE"))) {
            if (!overdue(room, now)) continue;
            try {
                closeIfOverdue(room.getId());
            } catch (RuntimeException failure) {
                org.slf4j.LoggerFactory.getLogger(getClass()).warn("Room {} could not be closed", room.getId(), failure);
            }
        }
    }

    /** Saved in its own transaction, so it stays when the caller's request fails. */
    void closeIfOverdue(UUID id) {
        ownTransaction.executeWithoutResult(status ->
                rooms.findLockedById(id).ifPresent(room -> applyTime(room, Instant.now())));
    }

    private boolean overdue(RoomEntity r, Instant now) {
        return "LOBBY".equals(r.getStatus()) ? !r.getExpiresAt().isAfter(now)
                : "LIVE".equals(r.getStatus()) && r.getStartedAt() != null
                        && !r.getStartedAt().plusSeconds(r.getDurationSeconds()).isAfter(now);
    }

    void applyTime(RoomEntity r, Instant now) {
        expireExtension(r, now);
        if (!overdue(r, now)) return;
        if ("LOBBY".equals(r.getStatus())) {
            end(r, "EXPIRED", null, now);
        } else {
            end(r, "TIMER", null, r.getStartedAt().plusSeconds(r.getDurationSeconds()));
        }
    }

    void end(RoomEntity r, String reason, UUID by, Instant now) {
        deactivateListeners(r, "LIVE".equals(r.getStatus()));
        if ("PENDING".equals(r.getExtensionStatus())) r.setExtensionStatus("DECLINED");
        r.setStatus("CANCELLED".equals(reason) || "EXPIRED".equals(reason) ? "CANCELLED" : "ENDED");
        r.setCode(null);
        r.setAudienceAllowed(false);
        r.setAudienceCode(null);
        r.setEndReason(reason);
        r.setEndedBy(by);
        r.setEndedAt(now);
        if ("ENDED".equals(r.getStatus()) && !"MODERATED".equals(reason) && !analysisUrl.isBlank() && !analysisToken.isBlank()) {
            // A debate that was left open for days would start a paid run that nobody waits for. Its report can still be asked for.
            boolean old = now.isBefore(Instant.now().minus(Duration.ofDays(1)));
            sessions.findByRoomId(r.getId()).ifPresent(session -> session.setAnalysisDispatch(old ? "FAILED" : "PENDING"));
        }
        rooms.save(r);
    }

    private void expireExtension(RoomEntity room, Instant now) {
        if ("PENDING".equals(room.getExtensionStatus())
                && room.getExtensionExpiresAt() != null
                && !room.getExtensionExpiresAt().isAfter(now)) {
            room.setExtensionStatus("DECLINED");
        }
    }

    private RoomResponses.Extension extensionSnapshot(RoomEntity room, Instant now) {
        expireExtension(room, now);
        return room.getExtensionStatus() == null ? null
                : new RoomResponses.Extension(room.getExtensionRequestedBy(), room.getExtensionStatus(),
                        room.getExtensionExpiresAt());
    }

    private String nextCode() {
        for (int i = 0; i < 10; i++) {
            StringBuilder b = new StringBuilder(8);
            for (int j = 0; j < 8; j++) {
                b.append(CODE_CHARS[random.nextInt(CODE_CHARS.length)]);
            }
            String code = b.toString();
            if (rooms.findByCode(code).isEmpty()) {
                return code;
            }
        }
        throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "code_generation_failed", "Could not create invite code");
    }

    private String nextAudienceCode() {
        for (int i = 0; i < 10; i++) {
            StringBuilder builder = new StringBuilder(8);
            for (int j = 0; j < 8; j++) {
                builder.append(CODE_CHARS[random.nextInt(CODE_CHARS.length)]);
            }
            String code = builder.toString();
            if (rooms.findByCode(code).isEmpty() && rooms.findByAudienceCode(code).isEmpty()) {
                return code;
            }
        }
        throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "code_generation_failed", "Could not create audience code");
    }

    private String normalizeCode(String value) {
        if (value == null) {
            throw validation("code");
        }
        String code = value.replaceAll("\\s", "").toUpperCase();
        if (!code.matches("[A-Z0-9]{8}")) {
            throw validation("code");
        }
        return code;
    }

    private String opposite(String side) {
        return "FOR".equals(side) ? "AGAINST" : "FOR";
    }

    private String stanceMode(RoomEntity r) {
        return "RANDOM".equals(r.getCreatorSide()) ? "RANDOM" : "CREATOR_PICKS";
    }

    private ApiException validation(String field) {
        return new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "validation_error", "Invalid " + field);
    }

    private ApiException conflict(String code) {
        return new ApiException(HttpStatus.CONFLICT, code, "Invalid room state");
    }

    private ApiException missing(String code) {
        return new ApiException(HttpStatus.NOT_FOUND, code, "Room is not available");
    }

    private RoomExpiredException expiredRoom() {
        return new RoomExpiredException();
    }

    private static final class RoomExpiredException extends ApiException {
        private RoomExpiredException() {
            super(HttpStatus.NOT_FOUND, "room_not_found", "Room is not available");
        }
    }

    private String liveKitToken(RoomEntity room, UserEntity user, RoomParticipantEntity seat, Instant now) {
        try {
            long iat = now.getEpochSecond();
            long exp = iat + 300;
            Map<String, Object> videoGrant = new LinkedHashMap<>();
            videoGrant.put("roomJoin", true);
            videoGrant.put("room", room.getId().toString());
            videoGrant.put("canSubscribe", true);
            videoGrant.put("canPublishData", seat != null);
            videoGrant.put("canPublish", seat != null && "VOICE".equals(seat.getInput()));
            if (seat == null) videoGrant.put("hidden", true);

            Map<String, Object> claims = new LinkedHashMap<>();
            claims.put("iss", liveKitKey);
            claims.put("sub", user.getId().toString());
            claims.put("name", user.getDisplayName());
            claims.put("nbf", iat);
            claims.put("exp", exp);
            claims.put("video", videoGrant);

            return sign(claims);
        } catch (Exception ex) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,"media_unavailable","Cannot issue token");
        }
    }

    // LiveKit gives connected people refreshed tokens that last about 10 minutes.
    private static final long LISTENER_TOKEN_LIFETIME_SECONDS = 600;

    @Value("${LIVEKIT_ADMIN_URL:${app.livekit.url:}}")
    private String mediaAdminUrl;

    private boolean removeLiveKitListener(UUID roomId, UUID userId) {
        if (liveKitUrl == null || liveKitUrl.isBlank()
                || liveKitKey == null || liveKitKey.isBlank()
                || liveKitSecret == null || liveKitSecret.isBlank()) {
            return true;
        }
        try {
            String url = (mediaAdminUrl == null || mediaAdminUrl.isBlank() ? liveKitUrl : mediaAdminUrl)
                    .replaceFirst("^ws", "http").replaceFirst("/$", "");
            String token = sign(Map.of(
                    "iss", liveKitKey,
                    "exp", Instant.now().plusSeconds(60).getEpochSecond(),
                    "video", Map.of("roomAdmin", true, "room", roomId.toString())
            ));
            var request = java.net.http.HttpRequest.newBuilder(
                            java.net.URI.create(url + "/twirp/livekit.RoomService/RemoveParticipant"))
                    .timeout(java.time.Duration.ofSeconds(4))
                    .header("Content-Type", "application/json")
                    .header("Authorization", "Bearer " + token)
                    .POST(java.net.http.HttpRequest.BodyPublishers.ofString(
                            objectMapper.writeValueAsString(Map.of(
                                    "room", roomId.toString(),
                                    "identity", userId.toString()
                            ))))
                    .build();
            int status = java.net.http.HttpClient.newHttpClient()
                    .send(request, java.net.http.HttpResponse.BodyHandlers.discarding())
                    .statusCode();
            if (status == 200 || status == 404) return true;
            org.slf4j.LoggerFactory.getLogger(getClass())
                    .warn("LiveKit listener removal returned status {} for room {}", status, roomId);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            org.slf4j.LoggerFactory.getLogger(getClass())
                    .warn("LiveKit listener removal interrupted for room {}", roomId);
        } catch (java.io.IOException | ApiException exception) {
            org.slf4j.LoggerFactory.getLogger(getClass())
                    .warn("LiveKit listener removal failed for room {}: {}", roomId, exception.getMessage());
        } catch (IllegalArgumentException exception) {
            org.slf4j.LoggerFactory.getLogger(getClass())
                    .warn("LiveKit listener removal has invalid configuration for room {}: {}", roomId, exception.getMessage());
        }
        return false;
    }

    void closeMedia(UUID id) {
        if (liveKitUrl == null || liveKitUrl.isBlank()) return;
        var jwt = sign(Map.of("iss",liveKitKey, "exp",Instant.now().plusSeconds(60).getEpochSecond(),
                "video",Map.of("roomCreate",true)));
        var url = mediaAdminUrl.replaceFirst("^ws","http").replaceFirst("/$","");
        var request = java.net.http.HttpRequest.newBuilder(java.net.URI.create(url + "/twirp/livekit.RoomService/DeleteRoom"))
                .timeout(java.time.Duration.ofSeconds(4)).header("Content-Type","application/json")
                .header("Authorization","Bearer " + jwt)
                .POST(java.net.http.HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(Map.of("room",id)))).build();
        try {
            int status = java.net.http.HttpClient.newHttpClient().send(request,java.net.http.HttpResponse.BodyHandlers.discarding()).statusCode();
            if (status != 200 && status != 404) throw new IllegalStateException();
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(ex);
        } catch (java.io.IOException ex) {
            throw new IllegalStateException(ex);
        }
    }

    private String sign(Map<String,Object> claims) {
        try {
            String header = b64("{\"alg\":\"HS256\",\"typ\":\"JWT\"}");

            String payload = b64(objectMapper.writeValueAsString(claims));
            String signingInput = header + "." + payload;

            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(liveKitSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            String signature = Base64.getUrlEncoder()
                    .withoutPadding()
                    .encodeToString(mac.doFinal(signingInput.getBytes(StandardCharsets.UTF_8)));
            return signingInput + "." + signature;
        } catch (Exception e) {
            throw new ApiException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "livekit_token_failed",
                    "Could not issue media token"
            );
        }
    }

    private String b64(String s) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(s.getBytes(StandardCharsets.UTF_8));
    }
}
