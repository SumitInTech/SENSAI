package sensai.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ChatMessageRequest(
        @NotBlank String content,
        @Size(max = 128) String requestId,
        Boolean retry) {

    public ChatMessageRequest(String content) {
        this(content, null, Boolean.FALSE);
    }
}
