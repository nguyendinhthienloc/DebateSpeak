package org.debatespeak.authify.factcheck;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class FactCheckConfigTest {
    final ObjectMapper mapper = JsonMapper.builder().build();

    @Test
    void emptyOrFakeProviderUsesTheOfflineFake() {
        assertThat(FactCheckConfig.search("", "", mapper)).isInstanceOf(FakeSearchAdapter.class);
        assertThat(FactCheckConfig.search(" FAKE ", "", mapper)).isInstanceOf(FakeSearchAdapter.class);
        assertThat(FactCheckConfig.llm(null, "", "", "", mapper)).isInstanceOf(FakeLLMAdapter.class);
        assertThat(FactCheckConfig.llm("fake", "", "", "", mapper).demo()).isTrue();
    }

    @Test
    void realProviderWithKeyUsesTheRealAdapter() {
        assertThat(FactCheckConfig.search("tavily", "key", mapper)).isInstanceOf(TavilySearchAdapter.class);
        assertThat(FactCheckConfig.llm("Gemini", "key", "", "", mapper)).isInstanceOf(GeminiLLMAdapter.class);
    }

    @Test
    void realProviderWithoutKeyOrUnknownNameFails() {
        assertThatThrownBy(() -> FactCheckConfig.search("tavily", " ", mapper).search("q", 3))
                .isInstanceOf(ProviderException.class).hasMessage("SEARCH_API_KEY is empty");
        assertThatThrownBy(() -> FactCheckConfig.llm("gemini", "", "", "", mapper).completeJson("p"))
                .isInstanceOf(ProviderException.class).hasMessage("LLM_API_KEY is empty");
        assertThatThrownBy(() -> FactCheckConfig.search("bing", "key", mapper).search("q", 3))
                .isInstanceOf(ProviderException.class);
    }

    @Test
    void fakeLlmRejectsUnknownPrompts() {
        assertThatThrownBy(() -> new FakeLLMAdapter(mapper).completeJson("hello"))
                .isInstanceOf(ProviderException.class);
    }
}
