package org.debatespeak.authify.factcheck;

/** An LLM behind a provider-agnostic interface (AGENTS.md §5.2). */
public interface LLMAdapter {

    /** Sends the prompt and returns the model's JSON text. Throws {@link ProviderException} on any provider failure. */
    String completeJson(String prompt);

    /** True for the offline fake, whose answers are not real evaluations. */
    default boolean demo() {
        return false;
    }
}
