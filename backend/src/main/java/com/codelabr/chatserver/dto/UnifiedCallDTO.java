package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.Call;
import com.codelabr.chatserver.domain.SipCallLog;
import lombok.*;

import java.time.Instant;

/**
 * Unified DTO for displaying both in-app calls and SIP calls in a single call history.
 * Uses a common structure that can represent both call types.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UnifiedCallDTO {
    private Long id;

    /**
     * Call source: "APP" for in-app calls, "SIP" for SIP phone calls
     */
    private String callSource;

    /**
     * Call type: "AUDIO", "VIDEO" for in-app calls, "PHONE" for SIP calls
     */
    private String callType;

    /**
     * Call direction: "OUTBOUND" or "INBOUND"
     * For in-app calls, derived from whether current user is caller or callee
     */
    private String direction;

    /**
     * Call status as string (normalized across both call types)
     */
    private String status;

    /**
     * The other party in the call.
     * For in-app calls: the other user
     * For SIP calls: constructed from phone number/contact info
     */
    private OtherPartyInfo otherParty;

    /**
     * Room ID (if associated with a chat room)
     */
    private Long roomId;

    private Instant createdAt;
    private Instant startedAt;
    private Instant endedAt;
    private Long durationSeconds;

    /**
     * Additional app-specific fields (only for in-app calls)
     */
    private Boolean videoEnabled;
    private Boolean screenShareUsed;
    private String endReason;

    /**
     * Additional SIP-specific fields (only for SIP calls)
     */
    private String phoneNumber;
    private Long externalContactId;

    /**
     * Information about the other party in the call
     */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class OtherPartyInfo {
        private Long userId;          // User ID if it's a user in the system
        private String displayName;   // Display name or contact name
        private String username;      // Username if available
        private String avatarUrl;     // Avatar URL if available
        private String phoneNumber;   // Phone number for SIP calls
        private Boolean isExternalContact; // True if this is an external contact (not a user)
    }

    /**
     * Create a UnifiedCallDTO from an in-app Call entity
     */
    public static UnifiedCallDTO fromAppCall(Call call, Long currentUserId) {
        boolean isOutbound = call.getCaller().getId().equals(currentUserId);
        var otherUser = isOutbound ? call.getCallee() : call.getCaller();

        return UnifiedCallDTO.builder()
                .id(call.getId())
                .callSource("APP")
                .callType(call.getType().name())
                .direction(isOutbound ? "OUTBOUND" : "INBOUND")
                .status(call.getStatus().name())
                .otherParty(OtherPartyInfo.builder()
                        .userId(otherUser.getId())
                        .displayName(otherUser.getDisplayName())
                        .username(otherUser.getUsername())
                        .avatarUrl(otherUser.getAvatarUrl())
                        .isExternalContact(false)
                        .build())
                .roomId(call.getRoom().getId())
                .createdAt(call.getCreatedAt())
                .startedAt(call.getStartedAt())
                .endedAt(call.getEndedAt())
                .durationSeconds(call.getDurationSeconds())
                .videoEnabled(call.getVideoEnabled())
                .screenShareUsed(call.getScreenShareUsed())
                .endReason(call.getEndReason() != null ? call.getEndReason().name() : null)
                .build();
    }

    /**
     * Create a UnifiedCallDTO from a SIP call log
     */
    public static UnifiedCallDTO fromSipCall(SipCallLog sipCall) {
        OtherPartyInfo otherParty;

        if (sipCall.getMatchedUser() != null) {
            // Phone number matched a user in the system
            var matchedUser = sipCall.getMatchedUser();
            otherParty = OtherPartyInfo.builder()
                    .userId(matchedUser.getId())
                    .displayName(matchedUser.getDisplayName())
                    .username(matchedUser.getUsername())
                    .avatarUrl(matchedUser.getAvatarUrl())
                    .phoneNumber(sipCall.getPhoneNumber())
                    .isExternalContact(false)
                    .build();
        } else if (sipCall.getContact() != null) {
            // External contact saved by user
            var contact = sipCall.getContact();
            otherParty = OtherPartyInfo.builder()
                    .displayName(contact.getName())
                    .phoneNumber(sipCall.getPhoneNumber())
                    .avatarUrl(contact.getAvatarUrl())
                    .isExternalContact(true)
                    .build();
        } else {
            // Unknown phone number
            otherParty = OtherPartyInfo.builder()
                    .displayName(sipCall.getContactName() != null
                            ? sipCall.getContactName()
                            : sipCall.getPhoneNumber())
                    .phoneNumber(sipCall.getPhoneNumber())
                    .isExternalContact(true)
                    .build();
        }

        return UnifiedCallDTO.builder()
                .id(sipCall.getId())
                .callSource("SIP")
                .callType("PHONE")
                .direction(sipCall.getDirection().name())
                .status(sipCall.getStatus().name())
                .otherParty(otherParty)
                .roomId(sipCall.getRoom() != null ? sipCall.getRoom().getId() : null)
                .createdAt(sipCall.getCreatedAt())
                .startedAt(sipCall.getStartedAt())
                .endedAt(sipCall.getEndedAt())
                .durationSeconds(sipCall.getDurationSeconds())
                .phoneNumber(sipCall.getPhoneNumber())
                .externalContactId(sipCall.getContact() != null ? sipCall.getContact().getId() : null)
                .build();
    }
}
