package sensai.backend.services.ai;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.document.Document;
import org.springframework.ai.vectorstore.SearchRequest;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.ai.vectorstore.filter.FilterExpressionBuilder;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;

import sensai.backend.ai.chat.ChatModelRouter;
import sensai.backend.dto.LearningPathStepDto;
import sensai.backend.entity.IndexStatus;
import sensai.backend.entity.Repository;
import sensai.backend.exceptions.BadRequestException;
import sensai.backend.services.RepoService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Service
@RequiredArgsConstructor
@Slf4j
public class LearningPathService {

    private final RepoService repoService;
    private final ChatModelRouter chatModelRouter;
    private final VectorStore vectorStore;
    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper;

    public List<LearningPathStepDto> generate(UUID repoId, UUID userId) {
        Repository repo = repoService.requireOwned(repoId, userId);
        if (repo.getIndexStatus() != IndexStatus.READY) {
            throw new BadRequestException("Repository must be indexed before generating a SENSAI learning path");
        }

        List<String> indexedFiles = fetchIndexedFilePaths(repoId);
        String codeContext = fetchRepresentativeContext(repoId);

        try {
            String systemPrompt = """
                    You are SENSAI, a senior software engineering mentor.
                    Given a repository's real file paths and code excerpts, create a 5-step guided onboarding syllabus
                    that teaches a developer how this specific repository works from entry point to data and UI.
                    Return ONLY a valid JSON array of 5 objects with these exact keys:
                    "stepNumber" (1..5), "title" (short), "focusArea" (2-3 words),
                    "summary" (1-2 crisp sentences), "keyFiles" (array of 1-3 exact file paths from the provided list),
                    and "explorePrompt" (a specific question to ask SENSAI about this step).
                    Do not include markdown code fences or any extra text outside the JSON array.
                    """;

            String userPrompt = "Repository: " + repo.getFullName()
                    + "\nPrimary Language: " + (repo.getLanguage() != null ? repo.getLanguage() : "Unknown")
                    + "\nDescription: " + (repo.getDescription() != null ? repo.getDescription() : "N/A")
                    + "\n\nIndexed Files (sample):\n"
                    + indexedFiles.stream().limit(40).collect(Collectors.joining("\n"))
                    + "\n\nCode Excerpts:\n" + codeContext;

            String raw = ChatClient.builder(chatModelRouter.getModel())
                    .build()
                    .prompt()
                    .system(systemPrompt)
                    .user(userPrompt)
                    .call()
                    .content();

            List<LearningPathStepDto> parsed = parseSteps(raw);
            if (parsed.size() >= 3) {
                return parsed;
            }
        } catch (Exception ex) {
            log.warn("LLM learning path generation fell back to deterministic syllabus for {}: {}",
                    repo.getFullName(), ex.getMessage());
        }

        return buildFallbackPath(repo, indexedFiles);
    }

    private List<String> fetchIndexedFilePaths(UUID repoId) {
        try {
            return jdbcTemplate.queryForList(
                    "SELECT DISTINCT metadata->>'filePath' FROM public.vector_store "
                            + "WHERE metadata->>'repoId' = ? AND metadata->>'filePath' IS NOT NULL "
                            + "ORDER BY metadata->>'filePath' LIMIT 60",
                    String.class,
                    repoId.toString());
        } catch (Exception ex) {
            return List.of();
        }
    }

    private String fetchRepresentativeContext(UUID repoId) {
        try {
            var filter = new FilterExpressionBuilder()
                    .eq(RagSettings.METADATA_REPO_ID, repoId.toString())
                    .build();

            var search = SearchRequest.builder()
                    .query("application entry point configuration authentication routes controllers services database")
                    .topK(8)
                    .filterExpression(filter)
                    .build();

            List<Document> docs = vectorStore.similaritySearch(search);
            return docs.stream()
                    .map(Document::getText)
                    .map(t -> t.length() > 600 ? t.substring(0, 600) + "..." : t)
                    .collect(Collectors.joining("\n---\n"));
        } catch (Exception ex) {
            return "";
        }
    }

    private List<LearningPathStepDto> parseSteps(String raw) throws Exception {
        if (raw == null || raw.isBlank()) {
            return List.of();
        }
        String cleaned = raw.trim();
        if (cleaned.startsWith("```")) {
            int firstNewline = cleaned.indexOf('\n');
            int lastFence = cleaned.lastIndexOf("```");
            if (firstNewline > 0 && lastFence > firstNewline) {
                cleaned = cleaned.substring(firstNewline + 1, lastFence).trim();
            }
        }
        return objectMapper.readValue(cleaned, new TypeReference<List<LearningPathStepDto>>() {
        });
    }

    private List<LearningPathStepDto> buildFallbackPath(Repository repo, List<String> files) {
        List<String> entry = pickMatching(files, "main", "app", "index", "readme", "package.json", "build.gradle");
        List<String> auth = pickMatching(files, "auth", "security", "login", "oauth", "config");
        List<String> core = pickMatching(files, "service", "controller", "route", "handler", "api");
        List<String> data = pickMatching(files, "repository", "model", "entity", "schema", "db", "sql");
        List<String> ui = pickMatching(files, "component", "page", "view", "client", "hook");

        return List.of(
                new LearningPathStepDto(
                        1,
                        "Entry Point & Project Setup",
                        "Bootstrap",
                        "Start at the root configuration and entry files to see how " + repo.getName() + " boots and wires dependencies.",
                        entry,
                        "Explain the main entry point and configuration setup of " + repo.getFullName()),
                new LearningPathStepDto(
                        2,
                        "Authentication & Configuration",
                        "Security & Config",
                        "Understand how environment variables, sessions, and access control are configured.",
                        auth,
                        "How are authentication, security, and environment configs handled?"),
                new LearningPathStepDto(
                        3,
                        "Core Business Logic & APIs",
                        "Core Pipeline",
                        "Trace the primary controllers, routes, and services that power the application.",
                        core,
                        "Walk through the main API endpoints and core service logic."),
                new LearningPathStepDto(
                        4,
                        "Data Models & Persistence",
                        "Data Layer",
                        "Inspect database entities, schemas, and queries to see how state is persisted.",
                        data,
                        "Explain the database models, schemas, and data flow."),
                new LearningPathStepDto(
                        5,
                        "UI Components & End-to-End Flow",
                        "Client Flow",
                        "Connect the backend APIs to the frontend views and user interactions.",
                        ui,
                        "How does the frontend connect to the backend APIs?")
        );
    }

    private List<String> pickMatching(List<String> files, String... keywords) {
        Set<String> picked = new LinkedHashSet<>();
        for (String f : files) {
            String lower = f.toLowerCase();
            for (String kw : keywords) {
                if (lower.contains(kw)) {
                    picked.add(f);
                    break;
                }
            }
            if (picked.size() >= 3) break;
        }
        if (picked.isEmpty() && !files.isEmpty()) {
            picked.add(files.get(0));
        }
        return new ArrayList<>(picked);
    }
}
