package sensai.backend.services;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import sensai.backend.dto.IndexStatusResponse;
import sensai.backend.dto.RepositoryResponse;
import sensai.backend.entity.Repository;
import sensai.backend.entity.User;
import sensai.backend.exceptions.NotFoundException;
import sensai.backend.repository.RepositoryRepository;
import sensai.backend.services.github.GithubApiClient;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class RepoService {
    private final RepositoryRepository repositoryRepository;
    private final UserService userService;
    private final GithubApiClient gitHubApiClient;

    @Transactional
    public List<RepositoryResponse> syncAndListRepos(UUID userId) {
        User user = userService.requiredById(userId);
        String token = userService.decryptAccessToken(user);
        List<Map<String, Object>> remoteRepos = gitHubApiClient.listUserRepos(token);

        List<Repository> saved = new ArrayList<>();

          for (Map<String, Object> remote : remoteRepos) {
            Long githubRepoId = toLong(remote.get("id"));
            Repository repo = repositoryRepository
                    .findByUserIdAndGithubRepoId(userId, githubRepoId)
                    .orElseGet(Repository::new);

            String fullName = String.valueOf(remote.get("full_name"));
            String[] parts = fullName.split("/", 2);

            repo.setUserId(userId);
            repo.setGithubRepoId(githubRepoId);
            repo.setOwner(parts.length > 0 ? parts[0] : String.valueOf(remote.get("owner")));
            repo.setName(parts.length > 1 ? parts[1] : String.valueOf(remote.get("name")));
            repo.setFullName(fullName);
            repo.setPrivate(Boolean.TRUE.equals(remote.get("private")));
            repo.setDefaultBranch(remote.get("default_branch") != null
                    ? String.valueOf(remote.get("default_branch"))
                    : "main");
            repo.setLanguage(remote.get("language") != null ? String.valueOf(remote.get("language")) : null);
            repo.setHtmlUrl(remote.get("html_url") != null ? String.valueOf(remote.get("html_url")) : null);
            repo.setDescription(remote.get("description") != null ? String.valueOf(remote.get("description")) : null);
            repo.setUpdatedAt(Instant.now());
            if (repo.getOwner() == null || repo.getOwner().isBlank()) {
                Object ownerObj = remote.get("owner");
                if (ownerObj instanceof Map<?, ?> ownerMap && ownerMap.get("login") != null) {
                    repo.setOwner(String.valueOf(ownerMap.get("login")));
                }
            }
            saved.add(repositoryRepository.save(repo));
        }
    
         return saved.stream()
                .sorted((a, b) -> a.getFullName().compareToIgnoreCase(b.getFullName()))
                .map(this::toResponse)
                .toList();
    }

    
    @Transactional(readOnly = true)
    public List<RepositoryResponse> listStored(UUID userId) {
        return repositoryRepository.findByUserIdOrderByFullNameAsc(userId).stream()
                .map(this::toResponse)
                .toList();
    }
    
    @Transactional(readOnly = true)
    public Repository requireOwned(UUID repoId, UUID userId) {
        return repositoryRepository.findByIdAndUserId(repoId, userId)
                .orElseThrow(() -> new NotFoundException("Repository not found"));
    }

    
    @Transactional(readOnly = true)
    public IndexStatusResponse status(UUID repoId, UUID userId) {
        Repository repo = requireOwned(repoId, userId);
        return new IndexStatusResponse(
                repo.getId(),
                repo.getIndexStatus(),
                repo.getFilesTotal(),
                repo.getFilesProcessed(),
                repo.getChunkCount(),
                repo.getIndexedAt(),
                repo.getErrorMessage());
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getReadme(UUID repoId, UUID userId) {
        Repository repo = requireOwned(repoId, userId);
        User user = userService.requiredById(userId);
        String token = userService.decryptAccessToken(user);
        String content = gitHubApiClient.getReadme(token, repo.getOwner(), repo.getName());

        if (content == null || content.isBlank()) {
            try {
                Map<String, Object> tree = gitHubApiClient.getRepoTree(
                        token, repo.getOwner(), repo.getName(), repo.getDefaultBranch());
                if (tree != null && tree.get("tree") instanceof List<?> entries) {
                    String fallbackPath = null;
                    for (Object obj : entries) {
                        if (obj instanceof Map<?, ?> entry && "blob".equals(String.valueOf(entry.get("type")))) {
                            String path = String.valueOf(entry.get("path"));
                            String lower = path.toLowerCase();
                            if (lower.equals("readme.md") || lower.equals("readme")) {
                                fallbackPath = path;
                                break;
                            }
                            if (fallbackPath == null && lower.endsWith("/readme.md")) {
                                fallbackPath = path;
                            }
                        }
                    }
                    if (fallbackPath != null) {
                        content = gitHubApiClient.getFileContent(
                                token, repo.getOwner(), repo.getName(), fallbackPath);
                    }
                }
            } catch (Exception ignored) {
                // Keep null content if fallback fails
            }
        }

        java.util.Map<String, Object> result = new java.util.HashMap<>();
        result.put("repositoryId", repo.getId().toString());
        result.put("name", repo.getName());
        result.put("content", content);
        return result;
    }

    @SuppressWarnings("unchecked")
    @Transactional(readOnly = true)
    public Map<String, Object> getTree(UUID repoId, UUID userId) {
        Repository repo = requireOwned(repoId, userId);
        User user = userService.requiredById(userId);
        String token = userService.decryptAccessToken(user);
        Map<String, Object> rawTree = gitHubApiClient.getRepoTree(
                token, repo.getOwner(), repo.getName(), repo.getDefaultBranch());

        List<Map<String, Object>> rawEntries = rawTree != null && rawTree.get("tree") instanceof List<?> list
                ? (List<Map<String, Object>>) list
                : List.of();

        List<Map<String, Object>> filtered = rawEntries.stream()
                .filter(e -> e.get("path") != null)
                .filter(e -> {
                    String p = String.valueOf(e.get("path"));
                    return !p.startsWith(".git/") && !p.contains("/.git/")
                            && !p.startsWith("node_modules/") && !p.contains("/node_modules/")
                            && !p.startsWith(".next/") && !p.contains("/.next/")
                            && !p.startsWith("build/") && !p.contains("/build/")
                            && !p.startsWith("target/") && !p.contains("/target/");
                })
                .limit(1500)
                .map(e -> {
                    Map<String, Object> item = new java.util.HashMap<>();
                    item.put("path", String.valueOf(e.get("path")));
                    item.put("type", String.valueOf(e.get("type")));
                    if (e.get("size") instanceof Number n) {
                        item.put("size", n.longValue());
                    }
                    return item;
                })
                .toList();

        Map<String, Object> result = new java.util.HashMap<>();
        result.put("repositoryId", repo.getId().toString());
        result.put("branch", repo.getDefaultBranch());
        result.put("truncated", rawTree != null && Boolean.TRUE.equals(rawTree.get("truncated")));
        result.put("entries", filtered);
        return result;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getFile(UUID repoId, UUID userId, String path) {
        if (path == null || path.isBlank()) {
            throw new sensai.backend.exceptions.BadRequestException("File path is required");
        }
        Repository repo = requireOwned(repoId, userId);
        User user = userService.requiredById(userId);
        String token = userService.decryptAccessToken(user);
        String content = gitHubApiClient.getFileContent(token, repo.getOwner(), repo.getName(), path);

        Map<String, Object> result = new java.util.HashMap<>();
        result.put("repositoryId", repo.getId().toString());
        result.put("path", path);
        result.put("content", content);
        return result;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listCommits(UUID repoId, UUID userId) {
        Repository repo = requireOwned(repoId, userId);
        User user = userService.requiredById(userId);
        String token = userService.decryptAccessToken(user);

        List<Map<String, Object>> rawCommits = gitHubApiClient.listCommits(
                token, repo.getOwner(), repo.getName(), repo.getDefaultBranch(), 15);

        return rawCommits.stream()
                .map(RepoService::toCommitSummary)
                .toList();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getCommitDetail(UUID repoId, UUID userId, String sha) {
        if (sha == null || sha.isBlank() || !sha.matches("^[a-fA-F0-9]{7,40}$")) {
            throw new sensai.backend.exceptions.BadRequestException("Valid commit SHA is required");
        }
        Repository repo = requireOwned(repoId, userId);
        User user = userService.requiredById(userId);
        String token = userService.decryptAccessToken(user);

        Map<String, Object> raw = gitHubApiClient.getCommitDetail(token, repo.getOwner(), repo.getName(), sha);
        if (raw == null) {
            throw new NotFoundException("Commit not found: " + sha);
        }

        Map<String, Object> summary = new java.util.HashMap<>(toCommitSummary(raw));
        Map<?, ?> rawStats = raw.get("stats") instanceof Map<?, ?> s ? s : Map.of();
        summary.put("additions", toInt(rawStats.get("additions")));
        summary.put("deletions", toInt(rawStats.get("deletions")));
        summary.put("totalChanges", toInt(rawStats.get("total")));

        List<Map<String, Object>> files = new ArrayList<>();
        if (raw.get("files") instanceof List<?> rawFiles) {
            for (Object entry : rawFiles) {
                if (!(entry instanceof Map<?, ?> f)) {
                    continue;
                }
                Map<String, Object> item = new java.util.HashMap<>();
                item.put("filename", String.valueOf(f.get("filename")));
                item.put("status", f.get("status") != null ? String.valueOf(f.get("status")) : "modified");
                item.put("additions", toInt(f.get("additions")));
                item.put("deletions", toInt(f.get("deletions")));
                item.put("changes", toInt(f.get("changes")));
                if (f.get("patch") != null) {
                    String patch = String.valueOf(f.get("patch"));
                    item.put("patch", patch.length() > 6000 ? patch.substring(0, 6000) + "\n... (diff truncated)" : patch);
                } else {
                    item.put("patch", null);
                }
                files.add(item);
            }
        }
        summary.put("files", files);
        return summary;
    }

    private static Map<String, Object> toCommitSummary(Map<?, ?> raw) {
        String sha = raw.get("sha") != null ? String.valueOf(raw.get("sha")) : "";
        String shortSha = sha.length() >= 7 ? sha.substring(0, 7) : sha;
        Map<?, ?> commitObj = raw.get("commit") instanceof Map<?, ?> c ? c : Map.of();
        Map<?, ?> commitAuthor = commitObj.get("author") instanceof Map<?, ?> a ? a : Map.of();
        Map<?, ?> ghAuthor = raw.get("author") instanceof Map<?, ?> g ? g : Map.of();

        String message = commitObj.get("message") != null ? String.valueOf(commitObj.get("message")) : "";
        String headline = message.contains("\n") ? message.substring(0, message.indexOf('\n')).trim() : message.trim();

        Map<String, Object> item = new java.util.HashMap<>();
        item.put("sha", sha);
        item.put("shortSha", shortSha);
        item.put("message", message);
        item.put("headline", headline);
        item.put("authorName", commitAuthor.get("name") != null ? String.valueOf(commitAuthor.get("name")) : "Unknown");
        item.put("authorLogin", ghAuthor.get("login") != null ? String.valueOf(ghAuthor.get("login")) : null);
        item.put("authorAvatar", ghAuthor.get("avatar_url") != null ? String.valueOf(ghAuthor.get("avatar_url")) : null);
        item.put("date", commitAuthor.get("date") != null ? String.valueOf(commitAuthor.get("date")) : null);
        item.put("htmlUrl", raw.get("html_url") != null ? String.valueOf(raw.get("html_url")) : null);
        return item;
    }

    private static int toInt(Object value) {
        if (value instanceof Number number) {
            return number.intValue();
        }
        try {
            return value != null ? Integer.parseInt(String.valueOf(value)) : 0;
        } catch (NumberFormatException ex) {
            return 0;
        }
    }

     public RepositoryResponse toResponse(Repository repo) {
        return new RepositoryResponse(
                repo.getId(),
                repo.getGithubRepoId(),
                repo.getOwner(),
                repo.getName(),
                repo.getFullName(),
                repo.isPrivate(),
                repo.getDefaultBranch(),
                repo.getLanguage(),
                repo.getHtmlUrl(),
                repo.getDescription(),
                repo.getIndexStatus(),
                repo.getIndexedAt(),
                repo.getChunkCount(),
                repo.getFilesTotal(),
                repo.getFilesProcessed(),
                repo.getErrorMessage());
    }

    private static Long toLong(Object value) {
        if (value instanceof Number number) {
            return number.longValue();
        }
        return Long.valueOf(String.valueOf(value));
    }
}