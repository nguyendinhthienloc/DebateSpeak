package org.debatespeak.authify.service;

import org.debatespeak.authify.dto.RoomRequests;
import org.debatespeak.authify.dto.RoomResponses;
import org.debatespeak.authify.entity.RoomEntity;
import org.debatespeak.authify.entity.RoomParticipantEntity;
import org.debatespeak.authify.entity.TopicEntity;
import org.debatespeak.authify.entity.UserEntity;
import org.debatespeak.authify.exception.ApiException;
import org.debatespeak.authify.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import tools.jackson.databind.ObjectMapper;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RoomServiceDebateControlsTests {
    private static final UUID ROOM_ID = UUID.randomUUID();
    private static final UUID TOPIC_ID = UUID.randomUUID();
    private static final UUID ALICE_ID = UUID.randomUUID();
    private static final UUID BOB_ID = UUID.randomUUID();

    @Mock private TopicRepository topics;
    @Mock private RoomRepository rooms;
    @Mock private RoomParticipantRepository participants;
    @Mock private DebateSessionRepository sessions;
    @Mock private TranscriptSegmentRepository segments;
    @Mock private UserRepository users;

    private RoomService service;
    private RoomEntity room;
    private UserEntity alice;
    private UserEntity bob;
    private RoomParticipantEntity aliceSeat;
    private RoomParticipantEntity bobSeat;

    @BeforeEach
    void setUp() {
        service = new RoomService(topics, rooms, participants, sessions, segments, users,
                mock(RoomListenerRepository.class), mock(FeedbackReportStore.class), new ObjectMapper(),
                mock(TranscriptionService.class), mock(AfterCommit.class),
                mock(org.springframework.transaction.PlatformTransactionManager.class));
        org.springframework.test.util.ReflectionTestUtils.setField(service, "analysisUrl", "");

        room = new RoomEntity();
        room.setId(ROOM_ID);
        room.setTopicId(TOPIC_ID.toString());
        room.setStatus("LIVE");
        room.setFormat("FREE_FLOW");
        room.setDurationSeconds(600);
        room.setStartedAt(Instant.now().minusSeconds(60));

        alice = user(ALICE_ID, "Alice");
        bob = user(BOB_ID, "Bob");
        aliceSeat = seat(ALICE_ID);
        bobSeat = seat(BOB_ID);

        when(rooms.findLockedById(ROOM_ID)).thenReturn(Optional.of(room));
        lenient().when(participants.findByRoomIdAndUserId(ROOM_ID, ALICE_ID)).thenReturn(Optional.of(aliceSeat));
        lenient().when(participants.findByRoomIdAndUserId(ROOM_ID, BOB_ID)).thenReturn(Optional.of(bobSeat));
        lenient().when(participants.findByRoomIdOrderByCreatorDesc(ROOM_ID)).thenReturn(List.of(aliceSeat, bobSeat));
        lenient().when(users.findById(ALICE_ID)).thenReturn(Optional.of(alice));
        lenient().when(users.findById(BOB_ID)).thenReturn(Optional.of(bob));
        lenient().when(topics.findById(TOPIC_ID.toString()))
                .thenReturn(Optional.of(new TopicEntity(TOPIC_ID.toString(), "Test motion", "Society", "B1")));
    }

    @Test
    void concedeRecordsTheConcedingParticipant() {
        RoomResponses.Snapshot result = service.end(alice, ROOM_ID, new RoomRequests.End("CONCEDED"));

        assertThat(result.status()).isEqualTo("ENDED");
        assertThat(result.endReason()).isEqualTo("CONCEDED");
        assertThat(result.endedBy()).isEqualTo(ALICE_ID);
    }

    @Test
    void eitherParticipantCanConcedeWithoutAwardingAWinner() {
        RoomResponses.Snapshot result = service.end(bob, ROOM_ID, new RoomRequests.End("CONCEDED"));

        assertThat(result.endedBy()).isEqualTo(BOB_ID);
        assertThat(result.endReason()).isEqualTo("CONCEDED");
    }

    @Test
    void requestCreatesOnePendingExtensionForTwentySeconds() {
        Instant before = Instant.now();

        RoomResponses.Snapshot result = service.extension(alice, ROOM_ID, new RoomRequests.Extension("REQUEST"));

        assertThat(result.extension().requestedBy()).isEqualTo(ALICE_ID);
        assertThat(result.extension().status()).isEqualTo("PENDING");
        assertThat(result.extension().expiresAt()).isAfter(before);
        assertThat(result.extension().expiresAt()).isBefore(before.plusSeconds(21));
    }

    @Test
    void onlyTheOtherParticipantCanAcceptAndAcceptanceAddsTwoMinutes() {
        room.setExtensionRequestedBy(ALICE_ID);
        room.setExtensionStatus("PENDING");
        room.setExtensionExpiresAt(Instant.now().plusSeconds(20));

        RoomResponses.Snapshot result = service.extension(bob, ROOM_ID, new RoomRequests.Extension("ACCEPT"));

        assertThat(room.getDurationSeconds()).isEqualTo(720);
        assertThat(result.extension().status()).isEqualTo("ACCEPTED");
    }

    @Test
    void requesterCannotAcceptTheirOwnExtension() {
        room.setExtensionRequestedBy(ALICE_ID);
        room.setExtensionStatus("PENDING");
        room.setExtensionExpiresAt(Instant.now().plusSeconds(20));

        assertConflict(() -> service.extension(alice, ROOM_ID, new RoomRequests.Extension("ACCEPT")));
    }

    @Test
    void duplicateRequestsAreRejected() {
        service.extension(alice, ROOM_ID, new RoomRequests.Extension("REQUEST"));

        assertConflict(() -> service.extension(bob, ROOM_ID, new RoomRequests.Extension("REQUEST")));
    }

    @Test
    void expiredRequestReadsAsDeclinedAndCannotBeAccepted() {
        room.setExtensionRequestedBy(ALICE_ID);
        room.setExtensionStatus("PENDING");
        room.setExtensionExpiresAt(Instant.now().minusSeconds(1));

        RoomResponses.Snapshot result = service.get(alice, ROOM_ID);
        assertThat(result.extension().status()).isEqualTo("DECLINED");

        assertConflict(() -> service.extension(bob, ROOM_ID, new RoomRequests.Extension("ACCEPT")));
    }

    @Test
    void extensionIsRejectedOutsideFreeFlowAfterCountdownAndWithFifteenSecondsLeft() {
        room.setFormat("TIMED_TURNS");
        assertConflict(() -> service.extension(alice, ROOM_ID, new RoomRequests.Extension("REQUEST")));

        room.setFormat("FREE_FLOW");
        room.setStartedAt(Instant.now().plusSeconds(3));
        assertConflict(() -> service.extension(alice, ROOM_ID, new RoomRequests.Extension("REQUEST")));

        room.setStartedAt(Instant.now().minusSeconds(room.getDurationSeconds() - 15L));
        assertConflict(() -> service.extension(alice, ROOM_ID, new RoomRequests.Extension("REQUEST")));
    }

    private static UserEntity user(UUID id, String name) {
        UserEntity user = new UserEntity();
        user.setId(id);
        user.setDisplayName(name);
        return user;
    }

    private static RoomParticipantEntity seat(UUID userId) {
        RoomParticipantEntity seat = new RoomParticipantEntity();
        seat.setRoomId(ROOM_ID);
        seat.setUserId(userId);
        return seat;
    }

    private static void assertConflict(Runnable action) {
        ApiException exception = assertThrows(ApiException.class, action::run);
        assertThat(exception.getStatus().value()).isEqualTo(409);
    }
}
