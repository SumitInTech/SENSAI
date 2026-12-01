package sensai.backend.dto;

import java.util.UUID;

public record CodeSearchResultDto(
        UUID repositoryId,
        String repositoryFullName,
        String filePath,
        String language,
        String snippet,
        String matchType
) {
}
