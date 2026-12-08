package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.Call;
import jakarta.validation.constraints.NotNull;
import lombok.*;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CallInitiateRequest {

    @NotNull(message = "Room ID is required")
    private Long roomId;

    @NotNull(message = "Call type is required")
    private Call.CallType type;
}
