package sensai.backend.controller;

import java.util.List;
import java.util.UUID;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import sensai.backend.dto.CodeSearchResultDto;
import sensai.backend.security.CurrentUser;
import sensai.backend.services.ai.CodeSearchService;
import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/search")
@RequiredArgsConstructor
public class SearchController {

    private final CurrentUser currentUser;
    private final CodeSearchService codeSearchService;

    @GetMapping
    public List<CodeSearchResultDto> search(
            @RequestParam("q") String query,
            @RequestParam(value = "repoId", required = false) UUID repoId,
            @RequestParam(value = "language", required = false) String language) {
        UUID userId = currentUser.require().getId();
        return codeSearchService.search(userId, query, repoId, language);
    }
}
