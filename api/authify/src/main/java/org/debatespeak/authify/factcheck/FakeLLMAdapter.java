package org.debatespeak.authify.factcheck;

import tools.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Offline, deterministic stand-in for an LLM. Used when LLM_PROVIDER is empty or "fake".
 * Sentences with numbers or research words become verifiable claims; sweeping words
 * ("everyone", "never") become not-verifiable claims. Verdicts come from a hash, so they are a demo only.
 */
public class FakeLLMAdapter implements LLMAdapter {
    private static final Pattern LINE = Pattern.compile("^\\[(\\d+)] (.*)$");
    private static final Pattern CLAIM = Pattern.compile("^CLAIM (\\d+): (.*)$");
    private static final Pattern SOURCE = Pattern.compile("^\\s+SOURCE (\\d+):");
    private static final Pattern FACTUAL = Pattern.compile(
            "\\d|\\b(percent|studies|study|research|according to|million|billion)\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern SWEEPING = Pattern.compile(
            "\\b(everyone|everybody|nobody|always|never|best|worst)\\b", Pattern.CASE_INSENSITIVE);
    private static final List<String> VERDICTS = List.of(
            "SUPPORTED", "PARTIALLY_SUPPORTED", "CONTRADICTED", "INSUFFICIENT_EVIDENCE");

    private final ObjectMapper mapper;

    public FakeLLMAdapter(ObjectMapper mapper) {
        this.mapper = mapper;
    }

    @Override
    public boolean demo() {
        return true;
    }

    @Override
    public String completeJson(String prompt) {
        if (prompt.startsWith(FactCheckPrompts.EXTRACT_TASK)) {
            return mapper.writeValueAsString(Map.of("claims", extract(prompt)));
        }
        if (prompt.startsWith(FactCheckPrompts.EVALUATE_TASK)) {
            return mapper.writeValueAsString(Map.of("results", evaluate(prompt)));
        }
        throw new ProviderException("Fake LLM got an unknown prompt");
    }

    private List<Map<String, Object>> extract(String prompt) {
        List<Map<String, Object>> claims = new ArrayList<>();
        for (String line : prompt.split("\n")) {
            Matcher m = LINE.matcher(line);
            if (!m.matches()) {
                continue;
            }
            for (String sentence : m.group(2).split("(?<=[.!?])\\s+")) {
                String quote = sentence.strip();
                boolean factual = FACTUAL.matcher(quote).find();
                if (quote.length() < 8 || !(factual || SWEEPING.matcher(quote).find())) {
                    continue;
                }
                Map<String, Object> claim = new LinkedHashMap<>();
                claim.put("quote", quote);
                claim.put("claim", quote);
                claim.put("verifiable", factual);
                claim.put("check_worthiness", factual ? 0.9 : 0.7);
                claims.add(claim);
            }
        }
        return claims;
    }

    private List<Map<String, Object>> evaluate(String prompt) {
        List<Map<String, Object>> results = new ArrayList<>();
        Map<String, Object> current = null;
        for (String line : prompt.split("\n")) {
            Matcher claim = CLAIM.matcher(line);
            if (claim.matches()) {
                current = new LinkedHashMap<>();
                current.put("claim_id", Integer.parseInt(claim.group(1)));
                current.put("verdict", VERDICTS.get(Math.floorMod(claim.group(2).hashCode(), VERDICTS.size())));
                current.put("confidence", "LOW");
                current.put("explanation", "Demo verdict from the offline fake. It did not read real evidence.");
                current.put("source_ids", new ArrayList<Integer>());
                results.add(current);
                continue;
            }
            Matcher source = SOURCE.matcher(line);
            if (current != null && source.find()) {
                @SuppressWarnings("unchecked")
                List<Integer> ids = (List<Integer>) current.get("source_ids");
                if (ids.isEmpty()) {
                    ids.add(Integer.parseInt(source.group(1)));
                }
            }
        }
        return results;
    }
}
