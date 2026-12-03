package org.debatespeak.authify.service;

import org.debatespeak.authify.dto.FactCheckResponses;
import org.debatespeak.authify.entity.*;
import org.debatespeak.authify.exception.ApiException;
import org.debatespeak.authify.factcheck.*;
import org.debatespeak.authify.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class FactCheckServiceTest {
    static final String LINH_TEXT = "Cars cause 40 percent of city air pollution. I think that matters.";
    static final String SAM_TEXT = "Everyone hates traffic jams in the morning.";

    final ObjectMapper mapper = JsonMapper.builder().build();
    final RoomRepository rooms = mock(RoomRepository.class);
    final RoomParticipantRepository participants = mock(RoomParticipantRepository.class);
    final TranscriptSegmentRepository segments = mock(TranscriptSegmentRepository.class);
    final UserRepository users = mock(UserRepository.class);
    final FactCheckRepository checks = mock(FactCheckRepository.class);

    final UUID roomId = UUID.randomUUID();
    final UserEntity linh = user("Linh");
    final UserEntity sam = user("Sam");
    final UserEntity stranger = user("Stranger");
    RoomEntity room;

    @BeforeEach
    void setUp() {
        room = new RoomEntity();
        room.setId(roomId);
        room.setStatus("ENDED");
        when(rooms.findById(roomId)).thenReturn(Optional.of(room));
        seat(linh);
        seat(sam);
        when(participants.findByRoomIdAndUserId(roomId, stranger.getId())).thenReturn(Optional.empty());
        when(users.findById(linh.getId())).thenReturn(Optional.of(linh));
        when(users.findById(sam.getId())).thenReturn(Optional.of(sam));
        when(checks.findByRoomId(roomId)).thenReturn(Optional.empty());
        when(checks.saveAndFlush(any())).thenAnswer(call -> call.getArgument(0));
        transcript(segment(1, linh, LINH_TEXT), segment(2, sam, SAM_TEXT));
    }

    @Test
    void fakeAdaptersGiveGroundedDemoResult() {
        FactCheckResponses.Result result = service(new FakeSearchAdapter(), new FakeLLMAdapter(mapper)).run(linh, roomId);

        assertThat(result.mode()).isEqualTo("DEMO");
        assertThat(result.claims()).hasSize(2);
        FactCheckResponses.Claim cars = result.claims().get(0);
        assertThat(cars.quote()).isEqualTo("Cars cause 40 percent of city air pollution.");
        assertThat(LINH_TEXT).contains(cars.quote());
        assertThat(cars.speakerName()).isEqualTo("Linh");
        assertThat(cars.verdict()).isIn("SUPPORTED", "PARTIALLY_SUPPORTED", "CONTRADICTED", "INSUFFICIENT_EVIDENCE");
        assertThat(cars.sources()).isNotEmpty().allMatch(s -> s.url().startsWith("https://example.org/"));
        FactCheckResponses.Claim traffic = result.claims().get(1);
        assertThat(traffic.speakerId()).isEqualTo(sam.getId());
        assertThat(traffic.verdict()).isEqualTo("NOT_VERIFIABLE");
        assertThat(traffic.sources()).isEmpty();
        verify(checks).saveAndFlush(any());
    }

    @Test
    void groundingGuardDropsFabricatedQuote() {
        LLMAdapter llm = scripted("""
                {"claims":[
                  {"quote":"Cars cause 40 percent of city air pollution.","claim":"Cars cause 40% of urban air pollution.","verifiable":true,"check_worthiness":0.9},
                  {"quote":"studies prove cars kill 90 percent of birds","claim":"Cars kill 90% of birds.","verifiable":true,"check_worthiness":0.95},
                  {"quote":"Cars cause 40 percent of urban pollution","claim":"Paraphrased.","verifiable":true,"check_worthiness":0.9}
                ]}""", """
                {"results":[{"claim_id":1,"verdict":"SUPPORTED","confidence":"HIGH","explanation":"Source 1 agrees.","source_ids":[1]}]}""");

        FactCheckResponses.Result result = service(new FakeSearchAdapter(), llm).run(linh, roomId);

        assertThat(result.claims()).extracting(FactCheckResponses.Claim::quote)
                .containsExactly("Cars cause 40 percent of city air pollution.");
        assertThat(result.claims().get(0).verdict()).isEqualTo("SUPPORTED");
        assertThat(result.claims().get(0).confidence()).isEqualTo("HIGH");
        assertThat(result.claims().get(0).speakerName()).isEqualTo("Linh");
    }

    @Test
    void verdictsAreNormalisedOrMadeHonest() {
        transcript(segment(1, linh, "Fact one has 1 number. Fact two has 2 numbers. Fact three has 3 numbers. Fact four has 4 numbers. Fact five has 5 numbers."));
        LLMAdapter llm = scripted("""
                {"claims":[
                  {"quote":"Fact one has 1 number.","claim":"one","verifiable":true,"check_worthiness":0.9},
                  {"quote":"Fact two has 2 numbers.","claim":"two","verifiable":true,"check_worthiness":0.9},
                  {"quote":"Fact three has 3 numbers.","claim":"three","verifiable":true,"check_worthiness":0.9},
                  {"quote":"Fact four has 4 numbers.","claim":"four","verifiable":true,"check_worthiness":0.9},
                  {"quote":"Fact five has 5 numbers.","claim":"five","verifiable":true,"check_worthiness":0.9}
                ]}""", """
                {"results":[
                  {"claim_id":1,"verdict":"Partially Supported","confidence":"medium","explanation":"Partly.","source_ids":[2]},
                  {"claim_id":2,"verdict":"TRUE","confidence":"HIGH","explanation":"Yes.","source_ids":[1]},
                  {"claim_id":3,"verdict":"SUPPORTED","confidence":"HIGH","explanation":"No citation.","source_ids":[]},
                  {"claim_id":4,"verdict":"contradicted","confidence":"sure","explanation":"Bad id.","source_ids":[7]}
                ]}""");

        List<FactCheckResponses.Claim> claims = service(new FakeSearchAdapter(), llm).run(linh, roomId).claims();

        assertThat(claims).extracting(FactCheckResponses.Claim::verdict).containsExactly(
                "PARTIALLY_SUPPORTED", "INSUFFICIENT_EVIDENCE", "INSUFFICIENT_EVIDENCE", "INSUFFICIENT_EVIDENCE",
                "INSUFFICIENT_EVIDENCE");
        assertThat(claims.get(0).confidence()).isEqualTo("MEDIUM");
        assertThat(claims.get(0).sources()).hasSize(1).allMatch(s -> s.url().contains("/2?"));
        assertThat(claims.subList(1, 5)).allMatch(c -> c.confidence().equals("LOW") && !c.sources().isEmpty());
        assertThat(claims.get(4).explanation()).isEqualTo("The evaluator gave no verdict for this claim.");
    }

    @Test
    void lowWorthinessIsDroppedAndAtMostEightClaimsAreKept() {
        StringBuilder text = new StringBuilder();
        StringBuilder json = new StringBuilder("{\"claims\":[");
        for (int i = 1; i <= 10; i++) {
            String quote = "Claim number " + i + " is here.";
            text.append(quote).append(' ');
            json.append(i > 1 ? "," : "").append("{\"quote\":\"").append(quote)
                    .append("\",\"verifiable\":false,\"check_worthiness\":").append(i == 10 ? 0.3 : 0.9).append('}');
        }
        transcript(segment(1, linh, text.toString().strip()));
        LLMAdapter llm = scripted(json + "]}", "{\"results\":[]}");

        List<FactCheckResponses.Claim> claims = service(new FakeSearchAdapter(), llm).run(linh, roomId).claims();

        assertThat(claims).hasSize(8).noneMatch(c -> c.quote().contains("number 10"));
    }

    @Test
    void noSearchResultsMeansInsufficientEvidenceWithoutEvaluator() {
        AtomicInteger calls = new AtomicInteger();
        LLMAdapter llm = prompt -> {
            calls.incrementAndGet();
            return "{\"claims\":[{\"quote\":\"Cars cause 40 percent of city air pollution.\",\"verifiable\":true,\"check_worthiness\":0.9}]}";
        };

        List<FactCheckResponses.Claim> claims = service((q, n) -> List.of(), llm).run(linh, roomId).claims();

        assertThat(claims).singleElement().satisfies(c -> {
            assertThat(c.verdict()).isEqualTo("INSUFFICIENT_EVIDENCE");
            assertThat(c.explanation()).isEqualTo("No sources were found.");
            assertThat(c.sources()).isEmpty();
        });
        assertThat(calls).hasValue(1);
    }

    @Test
    void nonParticipantGets403() {
        LLMAdapter llm = mock(LLMAdapter.class);
        FactCheckService service = service(new FakeSearchAdapter(), llm);

        assertThatThrownBy(() -> service.run(stranger, roomId)).isInstanceOfSatisfying(ApiException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
            assertThat(e.getCode()).isEqualTo("not_participant");
        });
        assertThatThrownBy(() -> service.get(stranger, roomId)).isInstanceOf(ApiException.class);
        verifyNoInteractions(llm);
    }

    @Test
    void roomThatHasNotEndedGets409() {
        room.setStatus("LIVE");
        LLMAdapter llm = mock(LLMAdapter.class);

        assertThatThrownBy(() -> service(new FakeSearchAdapter(), llm).run(linh, roomId))
                .isInstanceOfSatisfying(ApiException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(e.getCode()).isEqualTo("room_not_ended");
                });
        verifyNoInteractions(llm);
    }

    @Test
    void emptyTranscriptStoresNoClaimsWithoutCallingProviders() {
        transcript();
        LLMAdapter llm = mock(LLMAdapter.class);
        SearchAdapter search = mock(SearchAdapter.class);

        FactCheckResponses.Result result = service(search, llm).run(sam, roomId);

        assertThat(result.claims()).isEmpty();
        verify(llm, never()).completeJson(any());
        verify(search, never()).search(any(), anyInt());
        verify(checks).saveAndFlush(any());
    }

    @Test
    void providerFailureGives503AndStoresNothing() {
        LLMAdapter missingKey = prompt -> {
            throw new ProviderException("LLM_API_KEY is empty");
        };

        assertThatThrownBy(() -> service(new FakeSearchAdapter(), missingKey).run(linh, roomId))
                .isInstanceOfSatisfying(ApiException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
                    assertThat(e.getCode()).isEqualTo("fact_check_unavailable");
                });
        assertThatThrownBy(() -> service(new FakeSearchAdapter(), scripted("not json", "")).run(linh, roomId))
                .isInstanceOf(ApiException.class);
        verify(checks, never()).saveAndFlush(any());
    }

    @Test
    void storedResultIsReturnedWithoutCallingProviders() {
        FactCheckEntity stored = new FactCheckEntity();
        stored.setRoomId(roomId);
        stored.setMode("LIVE");
        stored.setCheckedAt(java.time.Instant.parse("2026-12-04T10:00:00Z"));
        stored.setClaimsJson("[]");
        when(checks.findByRoomId(roomId)).thenReturn(Optional.of(stored));
        LLMAdapter llm = mock(LLMAdapter.class);

        FactCheckResponses.Result result = service(new FakeSearchAdapter(), llm).run(sam, roomId);

        assertThat(result.mode()).isEqualTo("LIVE");
        assertThat(service(new FakeSearchAdapter(), llm).get(linh, roomId).claims()).isEmpty();
        verifyNoInteractions(llm);
        verify(checks, never()).saveAndFlush(any());
    }

    @Test
    void getBeforeAnyRunIs404() {
        assertThatThrownBy(() -> service(new FakeSearchAdapter(), new FakeLLMAdapter(mapper)).get(linh, roomId))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getCode()).isEqualTo("fact_check_not_found"));
    }

    FactCheckService service(SearchAdapter search, LLMAdapter llm) {
        return new FactCheckService(rooms, participants, segments, users, checks, search, llm, mapper);
    }

    static LLMAdapter scripted(String extraction, String evaluation) {
        return prompt -> prompt.startsWith(FactCheckPrompts.EXTRACT_TASK) ? extraction : evaluation;
    }

    void transcript(TranscriptSegmentEntity... rows) {
        when(segments.findByRoomIdAndSeqGreaterThanOrderBySeqAsc(roomId, 0)).thenReturn(List.of(rows));
    }

    TranscriptSegmentEntity segment(long seq, UserEntity speaker, String text) {
        TranscriptSegmentEntity s = new TranscriptSegmentEntity();
        s.setId(UUID.randomUUID());
        s.setRoomId(roomId);
        s.setUserId(speaker.getId());
        s.setSeq(seq);
        s.setText(text);
        s.setSource("TYPED");
        return s;
    }

    void seat(UserEntity user) {
        RoomParticipantEntity p = new RoomParticipantEntity();
        p.setRoomId(roomId);
        p.setUserId(user.getId());
        when(participants.findByRoomIdAndUserId(roomId, user.getId())).thenReturn(Optional.of(p));
    }

    static UserEntity user(String name) {
        UserEntity u = new UserEntity();
        u.setId(UUID.randomUUID());
        u.setDisplayName(name);
        return u;
    }
}
