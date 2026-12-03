package org.debatespeak.authify.factcheck;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/** Offline, deterministic search. Used when SEARCH_PROVIDER is empty or "fake". Results are clearly labelled as demo. */
public class FakeSearchAdapter implements SearchAdapter {

    @Override
    public boolean demo() {
        return true;
    }

    @Override
    public List<SearchResult> search(String query, int maxResults) {
        String q = URLEncoder.encode(query, StandardCharsets.UTF_8);
        List<SearchResult> results = new ArrayList<>();
        for (int i = 1; i <= Math.min(2, maxResults); i++) {
            results.add(new SearchResult(
                    "Demo source " + i + " (offline fake)",
                    "https://example.org/debatespeak-demo/" + i + "?q=" + q,
                    "Offline demo text for: " + query
            ));
        }
        return results;
    }
}
