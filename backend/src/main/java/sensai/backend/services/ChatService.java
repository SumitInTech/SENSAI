package sensai.backend.services;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;
import java.util.concurrent.atomic.AtomicBoolean;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import com.fasterxml.jackson.databind.ObjectMapper;

import sensai.backend.dto.ChatMessageResponse;
import sensai.backend.dto.ChatSessionResponse;
import sensai.backend.dto.CreateChatSessionRequest;
import sensai.backend.entity.ChatMessage;
import sensai.backend.entity.ChatSession;
import sensai.backend.entity.IndexStatus;
import sensai.backend.entity.MessageRole;
import sensai.backend.entity.Repository;
import sensai.backend.exceptions.BadRequestException;
import sensai.backend.exceptions.ConflictException;
import sensai.backend.exceptions.NotFoundException;
import sensai.backend.repository.ChatMessageRepository;
import sensai.backend.repository.ChatSessionRepository;
import sensai.backend.services.ai.ChatPromptBuilder;
import sensai.backend.services.ai.ChatStreamHandler;
import sensai.backend.services.ai.ChatStreamHandler.StreamRunHandle;
import sensai.backend.services.ai.ChatTitleExtractor;
import sensai.backend.services.ai.CitationMapper;
import sensai.backend.services.ai.CodeContextRetriever;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Chat sessions and the RAG chat pipeline entry point.
 *
 * <p>{@link #streamReply} enforces a per-session single-flight lock + requestId deduplication,
 * retrieves code context, and delegates token streaming to {@link ChatStreamHandler}.
 */
@Service
@Slf4j
@RequiredArgsConstructor
public class ChatService {

    private static final long REQUEST_ID_TTL_MS = 60_000L;

    private record ActiveSessionRun(String runToken, StreamRunHandle handle) {
    }

    private final ChatSessionRepository chatSessionRepository;
    private final ChatMessageRepository chatMessageRepository;
    private final RepoService repoService;
    private final CodeContextRetriever codeContextRetriever;
    private final ChatPromptBuilder chatPromptBuilder;
    private final ChatStreamHandler chatStreamHandler;
    private final CitationMapper citationMapper;
    private final ObjectMapper objectMapper;

    private final ConcurrentMap<UUID, ActiveSessionRun> activeSessionRuns = new ConcurrentHashMap<>();
    private final ConcurrentMap<String, Long> recentRequestIds = new ConcurrentHashMap<>();

    @Transactional
    public ChatSessionResponse createSession(UUID userId, CreateChatSessionRequest request) {
        Repository repo = repoService.requireOwned(request.repositoryId(), userId);
        if (repo.getIndexStatus() != IndexStatus.READY) {
            throw new BadRequestException("Repository must be indexed before chatting");
        }

        String title = request.title() != null && !request.title().isBlank()
                ? request.title().trim()
                : "New Chat";

        ChatSession session = ChatSession.builder()
                .userId(userId)
                .repositoryId(repo.getId())
                .title(title)
                .build();
        session = chatSessionRepository.save(session);
        return toSessionResponse(session);
    }

    @Transactional(readOnly = true)
    public List<ChatSessionResponse> listSessions(UUID userId, UUID repositoryId) {
        repoService.requireOwned(repositoryId, userId);
        return chatSessionRepository
                .findByUserIdAndRepositoryIdOrderByCreatedAtDesc(userId, repositoryId)
                .stream()
                .map(this::toSessionResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<ChatMessageResponse> getMessages(UUID userId, UUID sessionId) {
        ChatSession session = requireSession(userId, sessionId);
        return chatMessageRepository.findBySessionIdOrderByCreatedAtAsc(session.getId()).stream()
                .map(this::toMessageResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public boolean isSessionGenerating(UUID userId, UUID sessionId) {
        requireSession(userId, sessionId);
        return activeSessionRuns.containsKey(sessionId);
    }

    public void stopGeneration(UUID userId, UUID sessionId) {
        requireSession(userId, sessionId);
        ActiveSessionRun active = activeSessionRuns.remove(sessionId);
        if (active != null) {
            active.handle().cancelExplicitly();
        }
    }

    @Transactional(readOnly = true)
    public ChatSession requireSession(UUID userId, UUID sessionId) {
        return chatSessionRepository.findByIdAndUserId(sessionId, userId)
                .orElseThrow(() -> new NotFoundException("Chat session not found"));
    }

    @Transactional
    public ChatSessionResponse renameSession(UUID userId, UUID sessionId, String newTitle) {
        ChatSession session = requireSession(userId, sessionId);
        if (newTitle == null || newTitle.isBlank()) {
            throw new BadRequestException("Session title cannot be empty");
        }
        session.setTitle(newTitle.trim());
        session = chatSessionRepository.save(session);
        return toSessionResponse(session);
    }

    @Transactional
    public void deleteSession(UUID userId, UUID sessionId) {
        ChatSession session = requireSession(userId, sessionId);
        ActiveSessionRun active = activeSessionRuns.remove(session.getId());
        if (active != null) {
            active.handle().cancelExplicitly();
        }
        chatMessageRepository.deleteBySessionId(session.getId());
        chatSessionRepository.delete(session);
    }

    public SseEmitter streamReply(UUID userId, UUID sessionId, String userContent) {
        return streamReply(userId, sessionId, userContent, null, false);
    }

    public SseEmitter streamReply(
            UUID userId,
            UUID sessionId,
            String userContent,
            String requestId,
            boolean isRetry) {
        // 1. Ensure the session exists and the repo is indexed
        ChatSession session = requireSession(userId, sessionId);
        Repository repo = repoService.requireOwned(session.getRepositoryId(), userId);
        if (repo.getIndexStatus() != IndexStatus.READY) {
            throw new BadRequestException("Repository is not ready for chat");
        }

        // 2. Deduplicate identical clientRequestId retries within the recent window
        if (requestId != null && !requestId.isBlank()) {
            long now = System.currentTimeMillis();
            recentRequestIds.entrySet().removeIf(entry -> now - entry.getValue() > REQUEST_ID_TTL_MS);
            String dedupeKey = sessionId + ":" + requestId.trim();
            if (recentRequestIds.putIfAbsent(dedupeKey, now) != null) {
                throw new ConflictException("This request was already submitted and is currently being processed.");
            }
        }

        // 3. Enforce single-flight concurrency lock per chat session (HTTP 409 on parallel sends)
        String runToken = UUID.randomUUID().toString();
        StreamRunHandle handle = new StreamRunHandle();
        ActiveSessionRun currentRun = new ActiveSessionRun(runToken, handle);
        if (activeSessionRuns.putIfAbsent(sessionId, currentRun) != null) {
            throw new ConflictException(
                    "A response is already generating for this chat session. Please wait or stop the current reply first.");
        }

        AtomicBoolean lockReleased = new AtomicBoolean(false);
        Runnable releaseLock = () -> {
            if (lockReleased.compareAndSet(false, true)) {
                activeSessionRuns.remove(sessionId, currentRun);
            }
        };

        try {
            // 4. Auto-rename session if it has a default title
            String updatedTitle = null;
            if (ChatTitleExtractor.isDefaultTitle(session.getTitle())) {
                updatedTitle = ChatTitleExtractor.extractTitleEssence(userContent);
                session.setTitle(updatedTitle);
                session = chatSessionRepository.save(session);
            }

            // 5. Persist user message (or reuse matching tail USER message on explicit Retry so history stays clean)
            ChatMessage userMessage = resolveOrSaveUserMessage(session.getId(), userContent, isRetry);

            try {
                // 6. RAG retrieval — find code chunks similar to the question
                var retrievedContext = codeContextRetriever.retrieve(repo.getId(), userContent);

                // 7. Build LLM prompts from retrieved context + question
                String systemPrompt = chatPromptBuilder.systemPrompt(repo.getFullName());
                String userPrompt = chatPromptBuilder.userPrompt(retrievedContext.contextText(), userContent);

                // 8. Stream AI model response to the client (SSE) with background persistence on route changes
                return chatStreamHandler.stream(
                        session.getId(),
                        toMessageResponse(userMessage),
                        retrievedContext.citations(),
                        systemPrompt,
                        userPrompt,
                        updatedTitle,
                        handle,
                        releaseLock);
            } catch (Exception ex) {
                releaseLock.run();
                log.error("Failed preparing context for session {}", sessionId, ex);
                SseEmitter errorEmitter = new SseEmitter(10_000L);
                try {
                    if (updatedTitle != null) {
                        errorEmitter.send(SseEmitter.event()
                                .name("session_updated")
                                .data(toJson(Map.of("id", sessionId.toString(), "title", updatedTitle))));
                    }
                    errorEmitter.send(SseEmitter.event()
                            .name("user_message")
                            .data(toJson(toMessageResponse(userMessage))));
                    errorEmitter.send(SseEmitter.event()
                            .name("error")
                            .data(toJson(ChatStreamHandler.classifyError(ex))));
                    errorEmitter.complete();
                } catch (Exception sendEx) {
                    errorEmitter.completeWithError(sendEx);
                }
                return errorEmitter;
            }
        } catch (RuntimeException ex) {
            releaseLock.run();
            throw ex;
        }
    }

    private ChatMessage resolveOrSaveUserMessage(UUID sessionId, String userContent, boolean isRetry) {
        if (isRetry) {
            List<ChatMessage> existing = chatMessageRepository.findBySessionIdOrderByCreatedAtAsc(sessionId);
            if (!existing.isEmpty()) {
                ChatMessage last = existing.get(existing.size() - 1);
                if (last.getRole() == MessageRole.USER && userContent.equals(last.getContent())) {
                    return last;
                }
            }
        }
        return chatMessageRepository.save(ChatMessage.builder()
                .sessionId(sessionId)
                .role(MessageRole.USER)
                .content(userContent)
                .build());
    }

    @Transactional
    public ChatMessageResponse saveErrorMessage(UUID userId, UUID sessionId, String errorMessage) {
        ChatSession session = requireSession(userId, sessionId);
        String content = errorMessage.startsWith("⚠️") ? errorMessage : "⚠️ " + errorMessage;
        ChatMessage message = chatMessageRepository.save(ChatMessage.builder()
                .sessionId(session.getId())
                .role(MessageRole.ASSISTANT)
                .content(content)
                .citations("[]")
                .build());
        return toMessageResponse(message);
    }

    private String toJson(Object obj) {
        try {
            return objectMapper.writeValueAsString(obj);
        } catch (Exception ex) {
            return String.valueOf(obj);
        }
    }

    private ChatSessionResponse toSessionResponse(ChatSession session) {
        return new ChatSessionResponse(
                session.getId(),
                session.getRepositoryId(),
                session.getTitle(),
                session.getCreatedAt());
    }

    private ChatMessageResponse toMessageResponse(ChatMessage message) {
        return new ChatMessageResponse(
                message.getId(),
                message.getRole(),
                message.getContent(),
                citationMapper.fromJson(message.getCitations()),
                message.getCreatedAt());
    }
}
