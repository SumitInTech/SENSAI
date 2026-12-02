package sensai.backend.ai.chat;

import java.util.List;
import java.util.function.Supplier;

import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.prompt.ChatOptions;

/**
 * Provider-independent router for obtaining the configured chat / reasoning model.
 */
public interface ChatModelRouter {

    /**
     * Concrete target for chat generation, allowing primary and fallback model routing.
     */
    record ChatTarget(
            String providerName,
            String modelName,
            ChatModel chatModel,
            Supplier<ChatOptions.Builder<?>> optionsBuilder) {
    }

    /**
     * Returns the active {@link ChatModel} as determined by configuration.
     *
     * @return the configured chat model
     */
    ChatModel getModel();

    /**
     * Returns ordered chat model targets (primary first, followed by valid fallback models/providers).
     */
    default List<ChatTarget> getResilientTargets() {
        return List.of(new ChatTarget("primary", null, getModel(), null));
    }
}
