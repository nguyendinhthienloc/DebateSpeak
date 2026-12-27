package org.debatespeak.authify.service;

import java.time.Duration;
import java.time.Instant;
import java.util.*;
import org.debatespeak.authify.entity.*;
import org.debatespeak.authify.exception.ApiException;
import org.debatespeak.authify.repository.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@Service
public class TranscriptionService {
    public record Word(String word, Long start_ms, Long end_ms, Double confidence) {}
    public record Segment(UUID session_id, UUID room_id, UUID speaker_id, long seq, String source,
                          String text, Long at_ms, List<Word> words, List<List<Integer>> unclear) {}
    public record Speaker(UUID user_id, String stance, boolean consent, String input, long next_seq) {}
    public record Assignment(UUID room_id, UUID session_id, String status, long elapsed_ms, List<Speaker> speakers) {}
    public record Participant(UUID user_id, String display_name, String side) {}

    /** `interrupted`: rooms the worker cannot transcribe now, by its own account. */
    private record Poll(Instant at, Set<UUID> rooms, Set<UUID> interrupted) {}
    private volatile Poll latest = new Poll(Instant.EPOCH, Set.of(), Set.of());

    public String captionAvailability(RoomEntity room, Instant now) {
        var poll = latest;
        if (!"LIVE".equals(room.getStatus()) || !poll.rooms().contains(room.getId())) return null;
        return now.isBefore(poll.at().plusSeconds(5)) && !poll.interrupted().contains(room.getId()) ? "ON" : "UNAVAILABLE";
    }

    private final RoomRepository rooms;
    private final RoomParticipantRepository seats;
    private final DebateSessionRepository sessions;
    private final TranscriptSegmentRepository lines;
    private final UserRepository users;
    private final TopicRepository topics;
    private final ObjectMapper json;

    public TranscriptionService(RoomRepository rooms, RoomParticipantRepository seats,
            DebateSessionRepository sessions, TranscriptSegmentRepository lines,
            UserRepository users, TopicRepository topics, ObjectMapper json) {
        this.rooms = rooms;
        this.seats = seats;
        this.sessions = sessions;
        this.lines = lines;
        this.users = users;
        this.topics = topics;
        this.json = json;
    }

    private static ApiException unavailable() {
        return new ApiException(HttpStatus.CONFLICT, "speech_unavailable", "Session unavailable");
    }

    // How long the worker may save the last lines after a normal end.
    private static final Duration LAST_LINES = Duration.ofSeconds(8);
    private static final Set<String> NORMAL_ENDS = Set.of("TIMER", "MANUAL", "CONCEDED", "DISCONNECT");

    /** When a debate ends or ended the normal way. Nothing may be saved after any other end. */
    private static Optional<Instant> normalEnd(RoomEntity room) {
        if (room.getStartedAt() == null) return Optional.empty();
        if ("LIVE".equals(room.getStatus()))
            return Optional.of(room.getStartedAt().plusSeconds(room.getDurationSeconds()));
        return "ENDED".equals(room.getStatus()) && NORMAL_ENDS.contains(Objects.toString(room.getEndReason(), ""))
                ? Optional.ofNullable(room.getEndedAt()) : Optional.empty();
    }

    private static boolean savingLastLines(RoomEntity room, Instant now) {
        return normalEnd(room).filter(end -> !now.isBefore(end) && now.isBefore(end.plus(LAST_LINES))).isPresent();
    }

    private Optional<Assignment> eligible(RoomEntity room, Instant now) {
        var start = room.getStartedAt();
        boolean ending = savingLastLines(room, now);
        boolean live = "LIVE".equals(room.getStatus()) && normalEnd(room).filter(now::isBefore).isPresent();
        if (!live && !ending || start.isAfter(now)) return Optional.empty();
        var participants = seats.findByRoomIdOrderByCreatorDesc(room.getId());
        var session = sessions.findByRoomId(room.getId());
        if (participants.size() != 2 || session.isEmpty()) return Optional.empty();
        UUID sessionId = session.get().getId();
        List<Speaker> speakers = new ArrayList<>();
        for (var seat : participants) {
            if (!seat.isReady() || !"VOICE".equals(seat.getInput()) ||
                    !users.findById(seat.getUserId()).map(u -> !u.isSuspended() && u.getDeletedAt() == null).orElse(false))
                return Optional.empty();
            String stance = switch (Objects.toString(seat.getSide(), "")) {
                case "FOR" -> "AFFIRMATIVE";
                case "AGAINST" -> "NEGATIVE";
                default -> null;
            };
            if (stance == null) return Optional.empty();
            speakers.add(new Speaker(seat.getUserId(), stance, true, "VOICE",
                    lines.lastSpeech(sessionId, seat.getUserId()) + 1));
        }
        if (speakers.get(0).user_id().equals(speakers.get(1).user_id()) ||
                speakers.get(0).stance().equals(speakers.get(1).stance())) return Optional.empty();
        return Optional.of(new Assignment(room.getId(), sessionId, ending ? "ENDING" : "LIVE",
                Duration.between(start, now).toMillis(), speakers));
    }

    @Transactional(readOnly=true)
    public List<Assignment> assignments(Set<UUID> interrupted) {
        Instant now = Instant.now();
        var candidates = new ArrayList<>(rooms.findByStatus("LIVE"));
        candidates.addAll(rooms.findByStatusAndEndedAtAfter("ENDED", now.minus(LAST_LINES)));
        // A room that ends between the two queries is in both.
        var current = candidates.stream().distinct().flatMap(r -> eligible(r, now).stream()).toList();
        latest = new Poll(now, current.stream().map(Assignment::room_id)
                .collect(java.util.stream.Collectors.toUnmodifiableSet()), Set.copyOf(interrupted));
        return current;
    }

    private static void check(boolean valid) {
        if (!valid) throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY,
                "invalid_segment", "Invalid final speech segment");
    }

    private static void validate(UUID id, Segment s) {
        check(s != null && id.equals(s.room_id()) && "SPOKEN".equals(s.source()) &&
                s.speaker_id() != null && s.session_id() != null && s.seq() > 0 &&
                s.at_ms() != null && s.at_ms() >= 0 && s.text() != null && !s.text().isBlank() &&
                s.words() != null && s.unclear() != null);
        for (var w : s.words()) {
            check(w != null && w.word() != null && !w.word().isBlank() && w.start_ms() != null &&
                    w.end_ms() != null && w.start_ms() >= 0 && w.end_ms() >= w.start_ms() &&
                    w.confidence() != null && w.confidence() >= 0 && w.confidence() <= 1);
        }
        int length = s.text().codePointCount(0, s.text().length());
        for (var span : s.unclear()) {
            check(span != null && span.size() == 2 && span.get(0) != null && span.get(1) != null && span.get(0) >= 0 &&
                    span.get(1) > span.get(0) && span.get(1) <= length);
        }
    }

    @Transactional
    public Map<String, UUID> ingest(UUID id, Segment s) {
        validate(id, s);
        var room = rooms.findLockedById(id).orElseThrow(TranscriptionService::unavailable);
        var assignment = eligible(room, Instant.now()).orElseThrow(TranscriptionService::unavailable);
        if (!assignment.session_id().equals(s.session_id())) throw unavailable();
        if (room.getStartedAt().plusMillis(s.at_ms()).isAfter(normalEnd(room).orElseThrow())) throw unavailable();
        var speaker = assignment.speakers().stream().filter(p -> p.user_id().equals(s.speaker_id()))
                .findFirst().orElseThrow(TranscriptionService::unavailable);
        String words = json.writeValueAsString(s.words());
        String unclear = json.writeValueAsString(s.unclear());
        if (s.seq() != speaker.next_seq()) {
            var old = lines.findBySessionIdAndUserIdAndSpeakerSeq(s.session_id(), s.speaker_id(), s.seq())
                    .orElseThrow(TranscriptionService::unavailable);
            if (!old.getText().equals(s.text()) || old.getAtMs() != s.at_ms()
                    || !words.equals(old.getWords()) || !unclear.equals(old.getUnclear())) throw unavailable();
            return Map.of("id", old.getId());
        }
        var line = new TranscriptSegmentEntity();
        line.setId(UUID.randomUUID());
        line.setRoomId(id);
        line.setUserId(s.speaker_id());
        line.setSeq(lines.maxSeq(id) + 1);
        line.setText(s.text());
        line.setSource("SPOKEN");
        line.setAtMs(s.at_ms());
        line.speech(s.session_id(), s.seq(), words, unclear);
        lines.save(line);
        return Map.of("id", line.getId());
    }

    @Transactional(readOnly=true)
    public Map<String,Object> read(UUID id, UUID viewer) {
        var participants = seats.findByRoomIdOrderByCreatorDesc(id);
        if (participants.stream().noneMatch(p -> p.getUserId().equals(viewer)))
            throw new ApiException(HttpStatus.FORBIDDEN, "not_participant", "Room is not available");
        var room = rooms.findById(id).orElseThrow(TranscriptionService::unavailable);
        if (!"ENDED".equals(room.getStatus())) throw unavailable();
        var rows = lines.findByRoomIdOrderByAtMsAscSeqAsc(id);
        var people = participants.stream().map(p -> new Participant(p.getUserId(),
                users.findById(p.getUserId()).map(UserEntity::getDisplayName).orElse(null), p.getSide())).toList();
        var items = rows.stream().map(l -> Map.of("id", l.getId(), "user_id", l.getUserId(),
                "flagged", l.isFlagged(), "at_ms", l.getAtMs(), "source", l.getSource(), "text", l.getText(),
                "unclear", l.getUnclear() == null ? List.of() : json.readTree(l.getUnclear()))).toList();
        // A voice session has no final drain acknowledgement yet.
        boolean voice = participants.stream().anyMatch(p -> "VOICE".equals(p.getInput()));
        boolean saving = eligible(room, Instant.now()).isPresent();
        return Map.of("motion", room.getOriginalMotion() == null ? topics.findById(room.getTopicId()).orElseThrow().getMotion() : room.getOriginalMotion(),
                "started_at", room.getStartedAt(), "participants", people, "lines", items,
                "status", saving ? "PROCESSING" : voice ? "PARTIAL" : "COMPLETE");
    }
}
