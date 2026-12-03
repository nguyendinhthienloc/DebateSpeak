package org.debatespeak.authify.service;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import org.debatespeak.authify.dto.FactCheckResponses;
import org.debatespeak.authify.entity.FactCheckEntity;
import org.debatespeak.authify.entity.RoomEntity;
import org.debatespeak.authify.entity.TranscriptSegmentEntity;
import org.debatespeak.authify.entity.UserEntity;
import org.debatespeak.authify.exception.ApiException;
import org.debatespeak.authify.factcheck.FactCheckPrompts;
import org.debatespeak.authify.factcheck.LLMAdapter;
import org.debatespeak.authify.factcheck.ProviderException;
import org.debatespeak.authify.factcheck.SearchAdapter;
import org.debatespeak.authify.factcheck.SearchAdapter.SearchResult;
import org.debatespeak.authify.repository.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

import java.time.Instant;
import java.util.*;

/**
 * FG-08: checks the factual claims of an ended debate (specs/008-fg08-fact-check).
 * Extract claims (LLM) → grounding guard → search → evaluate (LLM) → map verdicts → store.
 * Provider calls run outside any database transaction.
 */
@Service
public class FactCheckService {
    static final int MAX_CLAIMS = 8;
    static final int MIN_QUOTE_LENGTH = 8;
    static final double MIN_WORTHINESS = 0.6;
    static final int RESULTS_PER_CLAIM = 3;
    static final int SNIPPET_MAX = 500;
    static final Set<String> VERDICTS = Set.of(
            "SUPPORTED", "PARTIALLY_SUPPORTED", "CONTRADICTED", "INSUFFICIENT_EVIDENCE", "NOT_VERIFIABLE");
    private static final Set<String> CONFIDENCE = Set.of("LOW", "MEDIUM", "HIGH");
    private static final Set<String> NEEDS_SOURCE = Set.of("SUPPORTED", "PARTIALLY_SUPPORTED", "CONTRADICTED");
    private static final Logger log = LoggerFactory.getLogger(FactCheckService.class);

    private final RoomRepository rooms;
    private final RoomParticipantRepository participants;
    private final TranscriptSegmentRepository segments;
    private final UserRepository users;
    private final FactCheckRepository checks;
    private final SearchAdapter search;
    private final LLMAdapter llm;
    private final ObjectMapper mapper;

    public FactCheckService(
            RoomRepository rooms,
            RoomParticipantRepository participants,
            TranscriptSegmentRepository segments,
            UserRepository users,
            FactCheckRepository checks,
            SearchAdapter search,
            LLMAdapter llm,
            ObjectMapper mapper
    ) {
        this.rooms = rooms;
        this.participants = participants;
        this.segments = segments;
        this.users = users;
        this.checks = checks;
        this.search = search;
        this.llm = llm;
        this.mapper = mapper;
    }

    public FactCheckResponses.Result get(UserEntity user, UUID roomId) {
        requireSeat(room(roomId), user);
        return checks.findByRoomId(roomId)
                .map(this::view)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "fact_check_not_found", "No fact check yet"));
    }

    public FactCheckResponses.Result run(UserEntity user, UUID roomId) {
        RoomEntity room = room(roomId);
        requireSeat(room, user);
        Optional<FactCheckEntity> stored = checks.findByRoomId(roomId);
        if (stored.isPresent()) {
            return view(stored.get());
        }
        if (!"ENDED".equals(room.getStatus())) {
            throw new ApiException(HttpStatus.CONFLICT, "room_not_ended", "The debate has not ended");
        }
        List<TranscriptSegmentEntity> transcript = segments.findByRoomIdAndSeqGreaterThanOrderBySeqAsc(roomId, 0);
        List<FactCheckResponses.Claim> claims;
        try {
            claims = transcript.isEmpty() ? List.of() : check(transcript);
        } catch (ProviderException e) {
            log.warn("Fact check for room {} unavailable: {}", roomId, e.getMessage());
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "fact_check_unavailable", "Fact-checking is unavailable");
        }
        return save(roomId, claims);
    }

    private List<FactCheckResponses.Claim> check(List<TranscriptSegmentEntity> transcript) {
        List<Candidate> candidates = extract(transcript);
        if (candidates.isEmpty()) {
            return List.of();
        }

        List<List<SearchResult>> evidence = new ArrayList<>();
        List<FactCheckPrompts.ClaimEvidence> toEvaluate = new ArrayList<>();
        for (int i = 0; i < candidates.size(); i++) {
            Candidate c = candidates.get(i);
            List<SearchResult> found = c.verifiable() ? clean(search.search(c.claim(), RESULTS_PER_CLAIM)) : List.of();
            evidence.add(found);
            if (!found.isEmpty()) {
                toEvaluate.add(new FactCheckPrompts.ClaimEvidence(i + 1, c.claim(), found));
            }
        }

        Map<Integer, Evaluation> evaluations = new HashMap<>();
        if (!toEvaluate.isEmpty()) {
            EvaluationOut out = parse(llm.completeJson(FactCheckPrompts.evaluation(toEvaluate)), EvaluationOut.class);
            if (out.results() != null) {
                for (Evaluation e : out.results()) {
                    if (e != null && e.claimId() != null) {
                        evaluations.putIfAbsent(e.claimId(), e);
                    }
                }
            }
        }

        Map<UUID, String> names = new HashMap<>();
        List<FactCheckResponses.Claim> claims = new ArrayList<>();
        for (int i = 0; i < candidates.size(); i++) {
            Candidate c = candidates.get(i);
            String name = names.computeIfAbsent(c.segment().getUserId(),
                    id -> users.findById(id).map(UserEntity::getDisplayName).orElse("Learner"));
            claims.add(verdict(c, name, evidence.get(i), evaluations.get(i + 1)));
        }
        return claims;
    }

    /** Asks for claims, then keeps only those whose quote is verbatim in one segment (the grounding guard). */
    private List<Candidate> extract(List<TranscriptSegmentEntity> transcript) {
        List<FactCheckPrompts.Line> lines = transcript.stream()
                .map(s -> new FactCheckPrompts.Line(s.getSeq(), s.getText()))
                .toList();
        ExtractionOut out = parse(llm.completeJson(FactCheckPrompts.extraction(lines)), ExtractionOut.class);
        if (out.claims() == null) {
            return List.of();
        }
        Set<String> seen = new HashSet<>();
        List<Candidate> kept = new ArrayList<>();
        for (ExtractedClaim e : out.claims()) {
            if (e == null || e.quote() == null) {
                continue;
            }
            String quote = e.quote().strip();
            double worthiness = e.checkWorthiness() == null ? MIN_WORTHINESS : e.checkWorthiness();
            if (quote.length() < MIN_QUOTE_LENGTH || worthiness < MIN_WORTHINESS || !seen.add(quote)) {
                continue;
            }
            Optional<TranscriptSegmentEntity> source = transcript.stream()
                    .filter(s -> s.getText() != null && s.getText().contains(quote))
                    .findFirst();
            if (source.isEmpty()) {
                log.info("Dropped a claim whose quote is not in the transcript");
                continue;
            }
            String claim = e.claim() == null || e.claim().isBlank() ? quote : e.claim().strip();
            kept.add(new Candidate(source.get(), quote, claim, !Boolean.FALSE.equals(e.verifiable()), worthiness));
        }
        return kept.stream()
                .sorted(Comparator.comparingDouble(Candidate::worthiness).reversed())
                .limit(MAX_CLAIMS)
                .sorted(Comparator.comparingLong(c -> c.segment().getSeq()))
                .toList();
    }

    private FactCheckResponses.Claim verdict(Candidate c, String speaker, List<SearchResult> found, Evaluation e) {
        if (!c.verifiable()) {
            return claim(c, speaker, "NOT_VERIFIABLE", "MEDIUM",
                    "This is an opinion, a prediction or too vague to check against sources.", List.of());
        }
        if (found.isEmpty()) {
            return claim(c, speaker, "INSUFFICIENT_EVIDENCE", "LOW", "No sources were found.", List.of());
        }
        if (e == null) {
            return claim(c, speaker, "INSUFFICIENT_EVIDENCE", "LOW",
                    "The evaluator gave no verdict for this claim.", found);
        }
        String verdict = normalize(e.verdict(), VERDICTS);
        if (verdict == null) {
            return claim(c, speaker, "INSUFFICIENT_EVIDENCE", "LOW",
                    "The evaluator's answer could not be read, so no verdict is given.", found);
        }
        List<SearchResult> cited = new ArrayList<>();
        if (e.sourceIds() != null) {
            e.sourceIds().stream()
                    .filter(Objects::nonNull)
                    .distinct()
                    .filter(id -> id >= 1 && id <= found.size())
                    .forEach(id -> cited.add(found.get(id - 1)));
        }
        if (NEEDS_SOURCE.contains(verdict) && cited.isEmpty()) {
            return claim(c, speaker, "INSUFFICIENT_EVIDENCE", "LOW",
                    "The evaluator cited no source, so no verdict is given.", found);
        }
        String confidence = Optional.ofNullable(normalize(e.confidence(), CONFIDENCE)).orElse("LOW");
        String explanation = e.explanation() == null || e.explanation().isBlank()
                ? "No explanation was given."
                : truncate(e.explanation().strip(), 600);
        return claim(c, speaker, verdict, confidence, explanation, cited.isEmpty() ? found : cited);
    }

    private FactCheckResponses.Claim claim(Candidate c, String speaker, String verdict, String confidence,
                                           String explanation, List<SearchResult> sources) {
        return new FactCheckResponses.Claim(
                c.segment().getSeq(),
                c.segment().getUserId(),
                speaker,
                c.quote(),
                c.claim(),
                verdict,
                confidence,
                explanation,
                sources.stream().map(s -> new FactCheckResponses.Source(s.title(), s.url())).toList()
        );
    }

    /** Untrusted web text: keep http(s) links only, strip tags and control characters, cut to length. */
    private List<SearchResult> clean(List<SearchResult> results) {
        if (results == null) {
            return List.of();
        }
        return results.stream()
                .filter(r -> r != null && r.url() != null && r.url().matches("(?i)https?://\\S+"))
                .map(r -> new SearchResult(
                        Optional.ofNullable(truncate(text(r.title()), 200)).filter(t -> !t.isEmpty()).orElse(r.url()),
                        r.url(),
                        truncate(text(r.snippet()), SNIPPET_MAX)))
                .limit(RESULTS_PER_CLAIM)
                .toList();
    }

    private static String text(String value) {
        if (value == null) {
            return "";
        }
        return value.replaceAll("<[^>]*>", " ").replaceAll("\\p{Cntrl}", " ").replaceAll("\\s+", " ").strip();
    }

    private static String truncate(String value, int max) {
        return value.length() <= max ? value : value.substring(0, max);
    }

    static String normalize(String value, Set<String> allowed) {
        if (value == null) {
            return null;
        }
        String v = value.strip().toUpperCase(Locale.ROOT).replaceAll("[\\s-]+", "_");
        return allowed.contains(v) ? v : null;
    }

    private <T> T parse(String raw, Class<T> type) {
        if (raw == null) {
            throw new ProviderException("LLM returned nothing");
        }
        String json = raw.strip();
        if (json.startsWith("```")) {
            json = json.replaceFirst("^```[a-zA-Z]*\\s*", "").replaceFirst("\\s*```$", "");
        }
        try {
            return mapper.readValue(json, type);
        } catch (RuntimeException e) {
            throw new ProviderException("LLM response was not the expected JSON", e);
        }
    }

    private FactCheckResponses.Result save(UUID roomId, List<FactCheckResponses.Claim> claims) {
        FactCheckEntity entity = new FactCheckEntity();
        entity.setId(UUID.randomUUID());
        entity.setRoomId(roomId);
        entity.setMode(search.demo() || llm.demo() ? "DEMO" : "LIVE");
        entity.setCheckedAt(Instant.now());
        entity.setClaimsJson(mapper.writeValueAsString(claims));
        try {
            return view(checks.saveAndFlush(entity));
        } catch (DataIntegrityViolationException e) {
            // The other participant stored a result first; theirs wins.
            return checks.findByRoomId(roomId).map(this::view).orElseThrow(() -> e);
        }
    }

    private FactCheckResponses.Result view(FactCheckEntity entity) {
        FactCheckResponses.Claim[] claims = mapper.readValue(entity.getClaimsJson(), FactCheckResponses.Claim[].class);
        return new FactCheckResponses.Result(entity.getRoomId(), entity.getMode(), entity.getCheckedAt(), List.of(claims));
    }

    private RoomEntity room(UUID id) {
        return rooms.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "room_not_found", "Room is not available"));
    }

    private void requireSeat(RoomEntity room, UserEntity user) {
        if (participants.findByRoomIdAndUserId(room.getId(), user.getId()).isEmpty()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "not_participant", "Room is not available");
        }
    }

    private record Candidate(TranscriptSegmentEntity segment, String quote, String claim, boolean verifiable,
                             double worthiness) { }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record ExtractionOut(List<ExtractedClaim> claims) { }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record ExtractedClaim(String quote, String claim, Boolean verifiable,
                          @JsonProperty("check_worthiness") Double checkWorthiness) { }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record EvaluationOut(List<Evaluation> results) { }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Evaluation(@JsonProperty("claim_id") Integer claimId, String verdict, String confidence,
                      String explanation, @JsonProperty("source_ids") List<Integer> sourceIds) { }
}
