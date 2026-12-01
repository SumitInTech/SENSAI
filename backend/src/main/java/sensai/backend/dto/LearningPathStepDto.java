package sensai.backend.dto;

import java.util.List;

public record LearningPathStepDto(
        int stepNumber,
        String title,
        String focusArea,
        String summary,
        List<String> keyFiles,
        String explorePrompt
) {
}
