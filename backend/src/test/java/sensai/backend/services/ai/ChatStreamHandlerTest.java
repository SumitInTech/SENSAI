package sensai.backend.services.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.List;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.model.ChatModel;

import sensai.backend.ai.chat.ChatModelProvider;
import sensai.backend.ai.chat.DefaultChatModelRouter;
import sensai.backend.services.ai.ChatStreamHandler.StructuredStreamError;

class ChatStreamHandlerTest {

    @Test
    @DisplayName("Should classify 503 overload as transient and retryable")
    void shouldClassify503AsRetryableModelOverload() {
        RuntimeException ex = new RuntimeException(
                "503 . This model is currently experiencing high demand. Spikes in demand are usually temporary.");

        assertThat(ChatStreamHandler.isTransientOverloadError(ex)).isTrue();

        StructuredStreamError classified = ChatStreamHandler.classifyError(ex);
        assertThat(classified.code()).isEqualTo("MODEL_OVERLOADED");
        assertThat(classified.status()).isEqualTo(503);
        assertThat(classified.retryable()).isTrue();
    }

    @Test
    @DisplayName("Should classify 401/403 API key errors as non-retryable auth errors")
    void shouldClassifyAuthErrorsAsNonRetryable() {
        RuntimeException ex = new RuntimeException("401 Unauthorized: Invalid API key");

        assertThat(ChatStreamHandler.isTransientOverloadError(ex)).isFalse();

        StructuredStreamError classified = ChatStreamHandler.classifyError(ex);
        assertThat(classified.code()).isEqualTo("AUTH_ERROR");
        assertThat(classified.status()).isEqualTo(401);
        assertThat(classified.retryable()).isFalse();
    }

    @Test
    @DisplayName("Should include Gemini fallback model and skip dummy OpenAI key in resilient targets")
    void shouldBuildResilientTargetsWithFallbackModel() {
        ChatModel geminiModel = mock(ChatModel.class);
        ChatModel openAiModel = mock(ChatModel.class);

        ChatModelProvider geminiProvider = mock(ChatModelProvider.class);
        when(geminiProvider.getProviderName()).thenReturn("gemini");
        when(geminiProvider.getChatModel()).thenReturn(geminiModel);

        ChatModelProvider openAiProvider = mock(ChatModelProvider.class);
        when(openAiProvider.getProviderName()).thenReturn("openai");
        when(openAiProvider.getChatModel()).thenReturn(openAiModel);

        DefaultChatModelRouter withoutOpenAiKey = new DefaultChatModelRouter(
                List.of(geminiProvider, openAiProvider),
                "gemini",
                "real-gemini-key",
                "dummy-key-for-dev",
                "gemini-3.5-flash",
                "gemini-2.5-flash",
                "gpt-4o-mini");

        assertThat(withoutOpenAiKey.getResilientTargets())
                .extracting(t -> t.providerName() + ":" + t.modelName())
                .containsExactly("gemini:gemini-3.5-flash", "gemini:gemini-2.5-flash");

        DefaultChatModelRouter withOpenAiKey = new DefaultChatModelRouter(
                List.of(geminiProvider, openAiProvider),
                "gemini",
                "real-gemini-key",
                "sk-real-key-1234",
                "gemini-3.5-flash",
                "gemini-2.5-flash",
                "gpt-4o-mini");

        assertThat(withOpenAiKey.getResilientTargets())
                .extracting(t -> t.providerName() + ":" + t.modelName())
                .containsExactly("gemini:gemini-3.5-flash", "gemini:gemini-2.5-flash", "openai:gpt-4o-mini");
    }
}
