package sensai.backend.ai.chat;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.google.genai.GoogleGenAiChatOptions;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Default implementation of {@link ChatModelRouter} that dynamically resolves
 * the configured {@link ChatModelProvider} and provides ordered fallback targets
 * for resilient handling of temporary upstream model overloads (503/429).
 */
@Component
public class DefaultChatModelRouter implements ChatModelRouter {

    private final Map<String, ChatModelProvider> providers;
    private final String activeProvider;
    private final String geminiApiKey;
    private final String openAiApiKey;
    private final String geminiModel;
    private final String geminiFallbackModel;
    private final String openAiModel;

    public DefaultChatModelRouter(
            List<ChatModelProvider> providerList,
            String activeProvider) {
        this(providerList, activeProvider, "", "", "gemini-3.5-flash", "gemini-2.5-flash", "gpt-4o-mini");
    }

    @Autowired
    public DefaultChatModelRouter(
            List<ChatModelProvider> providerList,
            @Value("${ai.chat.provider:openai}") String activeProvider,
            @Value("${ai.gemini.api-key:}") String geminiApiKey,
            @Value("${ai.openai.api-key:}") String openAiApiKey,
            @Value("${ai.gemini.chat.model:gemini-3.5-flash}") String geminiModel,
            @Value("${ai.gemini.fallback-chat.model:gemini-2.5-flash}") String geminiFallbackModel,
            @Value("${ai.openai.chat.model:gpt-4o-mini}") String openAiModel) {
        this.providers = providerList.stream()
                .collect(Collectors.toMap(
                        p -> p.getProviderName().toLowerCase().trim(),
                        Function.identity()
                ));
        this.activeProvider = activeProvider.toLowerCase().trim();
        this.geminiApiKey = geminiApiKey;
        this.openAiApiKey = openAiApiKey;
        this.geminiModel = geminiModel;
        this.geminiFallbackModel = geminiFallbackModel;
        this.openAiModel = openAiModel;
    }

    @Override
    public ChatModel getModel() {
        return requireProvider(activeProvider).getChatModel();
    }

    @Override
    public List<ChatTarget> getResilientTargets() {
        List<ChatTarget> targets = new ArrayList<>();
        ChatModelProvider primary = requireProvider(activeProvider);

        if ("gemini".equals(activeProvider)) {
            targets.add(new ChatTarget("gemini", geminiModel, primary.getChatModel(), null));

            if (geminiFallbackModel != null
                    && !geminiFallbackModel.isBlank()
                    && !geminiFallbackModel.trim().equalsIgnoreCase(geminiModel)) {
                String fallbackModelId = geminiFallbackModel.trim();
                targets.add(new ChatTarget(
                        "gemini",
                        fallbackModelId,
                        primary.getChatModel(),
                        () -> GoogleGenAiChatOptions.builder().model(fallbackModelId)));
            }

            if (providers.containsKey("openai") && isRealApiKey(openAiApiKey)) {
                targets.add(new ChatTarget(
                        "openai",
                        openAiModel,
                        providers.get("openai").getChatModel(),
                        null));
            }
        } else if ("openai".equals(activeProvider)) {
            targets.add(new ChatTarget("openai", openAiModel, primary.getChatModel(), null));

            if (providers.containsKey("gemini") && isRealApiKey(geminiApiKey)) {
                targets.add(new ChatTarget(
                        "gemini",
                        geminiModel,
                        providers.get("gemini").getChatModel(),
                        null));
            }
        } else {
            targets.add(new ChatTarget(activeProvider, null, primary.getChatModel(), null));
        }

        return targets;
    }

    private ChatModelProvider requireProvider(String providerName) {
        ChatModelProvider provider = providers.get(providerName);
        if (provider == null) {
            throw new IllegalArgumentException(
                    "Unsupported chat provider: '" + providerName +
                    "'. Supported providers: " + providers.keySet()
            );
        }
        return provider;
    }

    private boolean isRealApiKey(String key) {
        if (key == null || key.isBlank()) {
            return false;
        }
        String normalized = key.trim().toLowerCase();
        return !normalized.startsWith("dummy-")
                && !normalized.equals("changeme")
                && !normalized.equals("placeholder");
    }
}
