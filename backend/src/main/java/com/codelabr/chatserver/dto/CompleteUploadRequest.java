package com.codelabr.chatserver.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Step 2 of a presigned upload: the storage key from step 1, optionally attached to an existing message. */
public record CompleteUploadRequest(
        @NotBlank(message = "storageKey is required") @Size(max = 512) String storageKey,
        Long messageId) {
}
