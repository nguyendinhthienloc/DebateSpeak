package org.debatespeak.authify.controller;

import org.debatespeak.authify.entity.RoomEntity;
import org.debatespeak.authify.entity.UserEntity;
import org.debatespeak.authify.exception.GlobalExceptionHandler;
import org.debatespeak.authify.factcheck.FakeLLMAdapter;
import org.debatespeak.authify.factcheck.FakeSearchAdapter;
import org.debatespeak.authify.repository.*;
import org.debatespeak.authify.service.AuthService;
import org.debatespeak.authify.service.FactCheckService;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import tools.jackson.databind.json.JsonMapper;

import java.util.Optional;
import java.util.UUID;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** The HTTP mapping of the fact-check endpoint, without a database. */
class FactCheckControllerTest {

    @Test
    void nonParticipantGetsHttp403() throws Exception {
        UUID roomId = UUID.randomUUID();
        UserEntity stranger = new UserEntity();
        stranger.setId(UUID.randomUUID());
        RoomEntity room = new RoomEntity();
        room.setId(roomId);
        room.setStatus("ENDED");

        AuthService auth = mock(AuthService.class);
        when(auth.requireCurrentUser("Bearer t")).thenReturn(stranger);
        RoomRepository rooms = mock(RoomRepository.class);
        when(rooms.findById(roomId)).thenReturn(Optional.of(room));
        RoomParticipantRepository participants = mock(RoomParticipantRepository.class);
        when(participants.findByRoomIdAndUserId(roomId, stranger.getId())).thenReturn(Optional.empty());
        JsonMapper mapper = JsonMapper.builder().build();
        FactCheckService service = new FactCheckService(rooms, participants, mock(TranscriptSegmentRepository.class),
                mock(UserRepository.class), mock(FactCheckRepository.class), new FakeSearchAdapter(),
                new FakeLLMAdapter(mapper), mapper);

        MockMvc mvc = MockMvcBuilders.standaloneSetup(new FactCheckController(auth, service))
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();

        mvc.perform(post("/api/v1/rooms/{id}/fact-check", roomId).header("Authorization", "Bearer t"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("not_participant"));
    }
}
