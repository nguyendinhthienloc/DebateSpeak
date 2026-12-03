package org.debatespeak.authify.factcheck;

import java.util.List;

/** Web search behind a provider-agnostic interface (AGENTS.md §5.2). */
public interface SearchAdapter {

    /** Returns up to {@code maxResults} results. Throws {@link ProviderException} on any provider failure. */
    List<SearchResult> search(String query, int maxResults);

    /** True for the offline fake, whose results are not real evidence. */
    default boolean demo() {
        return false;
    }

    record SearchResult(String title, String url, String snippet) { }
}
