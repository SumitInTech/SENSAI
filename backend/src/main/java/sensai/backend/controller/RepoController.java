package sensai.backend.controller;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import sensai.backend.dto.IndexStatusResponse;
import sensai.backend.dto.LearningPathStepDto;
import sensai.backend.dto.RepositoryResponse;
import sensai.backend.entity.Repository;
import sensai.backend.security.CurrentUser;
import sensai.backend.services.RepoService;
import sensai.backend.services.ai.LearningPathService;
import sensai.backend.services.indexing.IndexingService;
import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/repos")
@RequiredArgsConstructor
public class RepoController {

    private final CurrentUser currentUser;
    private final RepoService repoService;

    private final IndexingService indexingService;
    private final LearningPathService learningPathService;

    @GetMapping
    public List<RepositoryResponse> list(
            @RequestParam(name = "refresh", defaultValue = "true") boolean refresh) {
        UUID userId = currentUser.require().getId();
        if (refresh) {
            return repoService.syncAndListRepos(userId);
        }
        return repoService.listStored(userId);
    }

    @GetMapping("/{id}")
    public RepositoryResponse get(@PathVariable UUID id) {
        UUID userId = currentUser.require().getId();
        return repoService.toResponse(repoService.requireOwned(id, userId));
    }

    @PostMapping("/{id}/index")
    public ResponseEntity<RepositoryResponse> index(@PathVariable UUID id) {
        UUID userId = currentUser.require().getId();
        Repository repo = indexingService.startIndexing(id, userId);
        indexingService.indexAsync(id, userId);
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(repoService.toResponse(repo));
    }

    @PostMapping("/{id}/unindex")
    public ResponseEntity<RepositoryResponse> unindex(@PathVariable UUID id) {
        UUID userId = currentUser.require().getId();
        Repository repo = indexingService.unindex(id, userId);
        return ResponseEntity.ok(repoService.toResponse(repo));
    }

    @PostMapping(path = { "/{id}/stop-indexing", "/{id}/stop" })
    public ResponseEntity<RepositoryResponse> stopIndexing(@PathVariable UUID id) {
        UUID userId = currentUser.require().getId();
        Repository repo = indexingService.stopIndexing(id, userId);
        return ResponseEntity.ok(repoService.toResponse(repo));
    }

    @GetMapping("/{id}/status")
    public IndexStatusResponse status(@PathVariable UUID id) {
        UUID userId = currentUser.require().getId();
        return repoService.status(id, userId);
    }

    @GetMapping("/{id}/readme")
    public ResponseEntity<java.util.Map<String, Object>> getReadme(@PathVariable UUID id) {
        UUID userId = currentUser.require().getId();
        return ResponseEntity.ok(repoService.getReadme(id, userId));
    }

    @GetMapping("/{id}/tree")
    public ResponseEntity<java.util.Map<String, Object>> getTree(@PathVariable UUID id) {
        UUID userId = currentUser.require().getId();
        return ResponseEntity.ok(repoService.getTree(id, userId));
    }

    @GetMapping("/{id}/file")
    public ResponseEntity<java.util.Map<String, Object>> getFile(
            @PathVariable UUID id,
            @RequestParam("path") String path) {
        UUID userId = currentUser.require().getId();
        return ResponseEntity.ok(repoService.getFile(id, userId, path));
    }

    @PostMapping("/{id}/learning-path")
    public ResponseEntity<List<LearningPathStepDto>> generateLearningPath(@PathVariable UUID id) {
        UUID userId = currentUser.require().getId();
        return ResponseEntity.ok(learningPathService.generate(id, userId));
    }

    @GetMapping("/{id}/commits")
    public ResponseEntity<List<java.util.Map<String, Object>>> getCommits(@PathVariable UUID id) {
        UUID userId = currentUser.require().getId();
        return ResponseEntity.ok(repoService.listCommits(id, userId));
    }

    @GetMapping("/{id}/commits/{sha}")
    public ResponseEntity<java.util.Map<String, Object>> getCommitDetail(
            @PathVariable UUID id,
            @PathVariable String sha) {
        UUID userId = currentUser.require().getId();
        return ResponseEntity.ok(repoService.getCommitDetail(id, userId, sha));
    }

}