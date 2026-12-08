package com.codelabr.chatserver.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

/** Step 1 of a presigned upload: what the browser is about to upload. */
public record PresignedUploadRequest(
        @NotNull(message = "roomId is required") Long roomId,
        @NotBlank(message = "filename is required") @Size(max = 255) String filename,
        @PositiveOrZero(message = "size must not be negative") long size,
        @Size(max = 255) String contentType) {
}
