package sensai.backend.services.ai;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.ai.document.Document;
import org.springframework.ai.vectorstore.SearchRequest;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.ai.vectorstore.filter.FilterExpressionBuilder;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import sensai.backend.dto.CodeSearchResultDto;
import sensai.backend.entity.IndexStatus;
import sensai.backend.entity.Repository;
import sensai.backend.repository.RepositoryRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Service
@RequiredArgsConstructor
@Slf4j
public class CodeSearchService {

    private static final int MAX_RESULTS = 20;
    private static final int SNIPPET_MAX_CHARS = 360;

    private final RepositoryRepository repositoryRepository;
    private final JdbcTemplate jdbcTemplate;
    private final VectorStore vectorStore;

    public List<CodeSearchResultDto> search(UUID userId, String query, UUID repositoryId, String language) {
        if (query == null || query.isBlank()) {
            return List.of();
        }
        String q = query.trim();

        List<Repository> readyRepos = repositoryRepository.findByUserIdOrderByFullNameAsc(userId).stream()
                .filter(r -> r.getIndexStatus() == IndexStatus.READY)
                .filter(r -> repositoryId == null || r.getId().equals(repositoryId))
                .toList();

        if (readyRepos.isEmpty()) {
            return List.of();
        }

        Map<String, Repository> repoById = readyRepos.stream()
                .collect(Collectors.toMap(r -> r.getId().toString(), r -> r));

        Map<String, CodeSearchResultDto> merged = new LinkedHashMap<>();

        // 1. Keyword & filePath search in PostgreSQL vector_store
        runKeywordSearch(q, language, repoById, merged);

        // 2. Semantic PGVector similarity search across ready repositories
        runSemanticSearch(q, language, repoById, merged);

        return merged.values().stream()
                .limit(MAX_RESULTS)
                .toList();
    }

    private void runKeywordSearch(
            String query,
            String language,
            Map<String, Repository> repoById,
            Map<String, CodeSearchResultDto> merged) {

        String placeholders = repoById.keySet().stream()
                .map(id -> "?")
                .collect(Collectors.joining(", "));

        StringBuilder sql = new StringBuilder(
                "SELECT content, metadata->>'repoId' AS repo_id, metadata->>'filePath' AS file_path, "
                        + "metadata->>'language' AS language, metadata->>'chunkIndex' AS chunk_index "
                        + "FROM public.vector_store "
                        + "WHERE metadata->>'repoId' IN (" + placeholders + ") "
                        + "AND (content ILIKE ? OR metadata->>'filePath' ILIKE ?)");

        List<Object> params = new ArrayList<>(repoById.keySet());
        String likePattern = "%" + query + "%";
        params.add(likePattern);
        params.add(likePattern);

        if (language != null && !language.isBlank() && !"All".equalsIgnoreCase(language)) {
            sql.append(" AND LOWER(COALESCE(metadata->>'language', '')) = LOWER(?)");
            params.add(language.trim());
        }
        sql.append(" LIMIT 15");

        try {
            jdbcTemplate.query(sql.toString(), rs -> {
                String repoIdStr = rs.getString("repo_id");
                Repository repo = repoById.get(repoIdStr);
                if (repo == null) return;

                String filePath = rs.getString("file_path");
                String lang = rs.getString("language");
                String chunkIdx = rs.getString("chunk_index");
                String content = rs.getString("content");

                String key = repoIdStr + "|" + filePath + "|" + (chunkIdx != null ? chunkIdx : "0");
                merged.putIfAbsent(key, new CodeSearchResultDto(
                        repo.getId(),
                        repo.getFullName(),
                        filePath != null ? filePath : "unknown",
                        lang,
                        extractSnippet(content, query),
                        "KEYWORD"));
            }, params.toArray());
        } catch (Exception ex) {
            log.warn("Keyword search failed: {}", ex.getMessage());
        }
    }

    private void runSemanticSearch(
            String query,
            String language,
            Map<String, Repository> repoById,
            Map<String, CodeSearchResultDto> merged) {
        try {
            Object[] repoIds = repoById.keySet().toArray();
            var filter = new FilterExpressionBuilder()
                    .in(RagSettings.METADATA_REPO_ID, repoIds)
                    .build();

            var searchRequest = SearchRequest.builder()
                    .query(query)
                    .topK(10)
                    .filterExpression(filter)
                    .build();

            List<Document> docs = vectorStore.similaritySearch(searchRequest);
            for (Document doc : docs) {
                Map<String, Object> meta = doc.getMetadata();
                String repoIdStr = String.valueOf(meta.getOrDefault(RagSettings.METADATA_REPO_ID, ""));
                Repository repo = repoById.get(repoIdStr);
                if (repo == null) continue;

                String filePath = String.valueOf(meta.getOrDefault("filePath", "unknown"));
                String lang = meta.get("language") != null ? String.valueOf(meta.get("language")) : null;
                if (language != null && !language.isBlank() && !"All".equalsIgnoreCase(language)) {
                    if (lang == null || !lang.equalsIgnoreCase(language.trim())) {
                        continue;
                    }
                }
                String chunkIdx = meta.get("chunkIndex") != null ? String.valueOf(meta.get("chunkIndex")) : "0";
                String key = repoIdStr + "|" + filePath + "|" + chunkIdx;

                if (merged.containsKey(key)) {
                    CodeSearchResultDto existing = merged.get(key);
                    merged.put(key, new CodeSearchResultDto(
                            existing.repositoryId(),
                            existing.repositoryFullName(),
                            existing.filePath(),
                            existing.language(),
                            existing.snippet(),
                            "HYBRID"));
                } else {
                    merged.put(key, new CodeSearchResultDto(
                            repo.getId(),
                            repo.getFullName(),
                            filePath,
                            lang,
                            extractSnippet(doc.getText(), query),
                            "SEMANTIC"));
                }
            }
        } catch (Exception ex) {
            log.warn("Semantic vector search skipped (falling back to keyword results): {}", ex.getMessage());
        }
    }

    private static String extractSnippet(String content, String query) {
        if (content == null || content.isBlank()) return "";
        String normalized = content.replace("\r\n", "\n");
        if (normalized.length() <= SNIPPET_MAX_CHARS) {
            return normalized;
        }
        int idx = normalized.toLowerCase().indexOf(query.toLowerCase());
        if (idx < 0) {
            return normalized.substring(0, SNIPPET_MAX_CHARS) + "…";
        }
        int start = Math.max(0, idx - 100);
        int end = Math.min(normalized.length(), start + SNIPPET_MAX_CHARS);
        String prefix = start > 0 ? "…" : "";
        String suffix = end < normalized.length() ? "…" : "";
        return prefix + normalized.substring(start, end) + suffix;
    }
}
