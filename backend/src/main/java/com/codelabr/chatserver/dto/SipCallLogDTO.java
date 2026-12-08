package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.SipCallLog;
import lombok.*;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SipCallLogDTO {
    private Long id;
    private Long userId;
    private String phoneNumber;
    private Long contactId;
    private String contactName;
    private SipCallLog.CallDirection direction;
    private SipCallLog.CallStatus status;
    private Instant startedAt;
    private Instant endedAt;
    private Long durationSeconds;
    private Instant createdAt;

    // Indicate this is a SIP call in unified call history
    @Builder.Default
    private String callSource = "SIP";

    // Contact details if available
    private ExternalContactDTO contact;

    public static SipCallLogDTO fromEntity(SipCallLog callLog) {
        SipCallLogDTOBuilder builder = SipCallLogDTO.builder()
                .id(callLog.getId())
                .userId(callLog.getUser().getId())
                .phoneNumber(callLog.getPhoneNumber())
                .contactName(callLog.getContactName())
                .direction(callLog.getDirection())
                .status(callLog.getStatus())
                .startedAt(callLog.getStartedAt())
                .endedAt(callLog.getEndedAt())
                .durationSeconds(callLog.getDurationSeconds())
                .createdAt(callLog.getCreatedAt());

        if (callLog.getContact() != null) {
            builder.contactId(callLog.getContact().getId());
            builder.contact(ExternalContactDTO.fromEntity(callLog.getContact()));
        }

        return builder.build();
    }
}
