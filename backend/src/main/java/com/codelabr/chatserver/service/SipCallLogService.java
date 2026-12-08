package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.ExternalContact;
import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.domain.SipCallLog;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.dto.SipCallLogDTO;
import com.codelabr.chatserver.dto.SipCallLogRequest;
import com.codelabr.chatserver.repository.ExternalContactRepository;
import com.codelabr.chatserver.repository.RoomRepository;
import com.codelabr.chatserver.repository.SipCallLogRepository;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.transaction.annotation.Transactional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class SipCallLogService {

    private final SipCallLogRepository callLogRepository;
    private final ExternalContactRepository contactRepository;
    private final RoomRepository roomRepository;
    private final UserService userService;
    private final MessageService messageService;
    private final RoomService roomService;
    private final SimpMessagingTemplate messagingTemplate;

    /**
     * Log a new SIP call
     */
    @Transactional
    public SipCallLogDTO logCall(String keycloakId, SipCallLogRequest request) {
        User user = userService.findByKeycloakId(keycloakId);

        // Try to find matching contact
        ExternalContact contact = contactRepository
                .findByUserIdAndPhoneNumber(user.getId(), request.getPhoneNumber())
                .orElse(null);

        // Determine contact name
        String contactName = request.getContactName();
        if (contactName == null && contact != null) {
            contactName = contact.getName();
        }

        SipCallLog callLog = SipCallLog.builder()
                .user(user)
                .phoneNumber(request.getPhoneNumber())
                .contact(contact)
                .contactName(contactName)
                .direction(request.getDirection())
                .status(request.getStatus())
                .startedAt(request.getStartedAt())
                .endedAt(request.getEndedAt())
                .durationSeconds(request.getDurationSeconds())
                .build();

        SipCallLog saved = callLogRepository.save(callLog);
        log.info("SIP call logged: {} {} {} - {}",
                request.getDirection(), request.getPhoneNumber(), request.getStatus(), user.getUsername());

        // Send WebSocket notification to refresh call history
        sendSipCallEvent(user.getKeycloakId(), SipCallLogDTO.fromEntity(saved), "CALL_STARTED");

        return SipCallLogDTO.fromEntity(saved);
    }

    /**
     * Update a call log (e.g., when call ends)
     * If the call has ended, attempts to match the phone number to a user
     * and create a system message in their DIRECT chat room.
     */
    @Transactional
    public SipCallLogDTO updateCallLog(String keycloakId, Long callId, SipCallLogRequest request) {
        User user = userService.findByKeycloakId(keycloakId);
        SipCallLog callLog = callLogRepository.findById(callId)
                .orElseThrow(() -> new RuntimeException("Call log not found"));

        if (!callLog.getUser().getId().equals(user.getId())) {
            throw new RuntimeException("Call log not found");
        }

        SipCallLog.CallStatus previousStatus = callLog.getStatus();
        callLog.setStatus(request.getStatus());
        if (request.getStartedAt() != null) {
            callLog.setStartedAt(request.getStartedAt());
        }
        if (request.getEndedAt() != null) {
            callLog.setEndedAt(request.getEndedAt());
        }
        if (request.getDurationSeconds() != null) {
            callLog.setDurationSeconds(request.getDurationSeconds());
        }

        SipCallLog saved = callLogRepository.save(callLog);

        // If call just ended (status changed to a terminal state), create system message
        if (isTerminalStatus(request.getStatus()) && !isTerminalStatus(previousStatus)) {
            createSipCallSystemMessage(saved, user);
            // Send WebSocket notification for call ended
            sendSipCallEvent(user.getKeycloakId(), SipCallLogDTO.fromEntity(saved), "CALL_ENDED");
        } else {
            // Send WebSocket notification for status update
            sendSipCallEvent(user.getKeycloakId(), SipCallLogDTO.fromEntity(saved), "CALL_UPDATED");
        }

        return SipCallLogDTO.fromEntity(saved);
    }

    /**
     * Check if a call status is terminal (call has ended)
     */
    private boolean isTerminalStatus(SipCallLog.CallStatus status) {
        return status == SipCallLog.CallStatus.ENDED ||
               status == SipCallLog.CallStatus.MISSED ||
               status == SipCallLog.CallStatus.DECLINED ||
               status == SipCallLog.CallStatus.FAILED ||
               status == SipCallLog.CallStatus.BUSY ||
               status == SipCallLog.CallStatus.NO_ANSWER;
    }

    /**
     * Send a SIP call event via WebSocket to notify frontend to refresh call history
     */
    private void sendSipCallEvent(String keycloakId, SipCallLogDTO callLog, String eventType) {
        Map<String, Object> eventData = new HashMap<>();
        eventData.put("eventType", eventType);
        eventData.put("callLog", callLog);

        WebSocketMessage wsMessage = WebSocketMessage.builder()
                .type(WebSocketMessage.MessageType.SIP_CALL_EVENT)
                .timestamp(Instant.now())
                .data(eventData)
                .build();

        messagingTemplate.convertAndSendToUser(keycloakId, "/queue/calls", wsMessage);
        log.debug("Sent SIP_CALL_EVENT {} to user {}", eventType, keycloakId);
    }

    /**
     * Create a system message for a SIP call in the DIRECT room with the matched user.
     * Only creates the message if the phone number matches a user in the system.
     */
    private void createSipCallSystemMessage(SipCallLog callLog, User caller) {
        try {
            // Try to find a user matching the phone number
            User matchedUser = userService.findByPhoneNumber(callLog.getPhoneNumber());
            if (matchedUser == null) {
                log.debug("No user found matching phone number {} - no system message created",
                        callLog.getPhoneNumber());
                return;
            }

            // Don't create message if calling yourself
            if (matchedUser.getId().equals(caller.getId())) {
                log.debug("Matched user is the caller - no system message created");
                return;
            }

            // Store the matched user reference
            callLog.setMatchedUser(matchedUser);

            // Find or create DIRECT room between caller and matched user
            Room room = findOrCreateDirectRoom(caller, matchedUser);
            callLog.setRoom(room);

            // Build structured call data for frontend i18n
            Map<String, Object> callData = new HashMap<>();
            callData.put("sipCallId", callLog.getId());
            callData.put("callType", "PHONE"); // Distinguish from VIDEO/AUDIO in-app calls
            callData.put("callSource", "SIP");
            callData.put("status", callLog.getStatus().name());
            callData.put("direction", callLog.getDirection().name());
            callData.put("callerId", caller.getId());
            callData.put("callerName", caller.getDisplayName() != null
                    ? caller.getDisplayName()
                    : caller.getUsername());
            callData.put("phoneNumber", callLog.getPhoneNumber());

            if (callLog.getDurationSeconds() != null && callLog.getDurationSeconds() > 0) {
                callData.put("durationSeconds", callLog.getDurationSeconds());
            }

            // Determine who initiated the call for system message context
            Long actorId = callLog.getDirection() == SipCallLog.CallDirection.OUTBOUND
                    ? caller.getId()
                    : matchedUser.getId();

            // Create the system message
            Long messageId = messageService.sendCallSystemMessage(room.getId(), callData, actorId);
            callLog.setSystemMessageId(messageId);

            // Save the updated call log with references
            callLogRepository.save(callLog);

            log.info("Created SIP call system message {} in room {} for call {}",
                    messageId, room.getId(), callLog.getId());

        } catch (Exception e) {
            log.error("Failed to create SIP call system message for call {}: {}",
                    callLog.getId(), e.getMessage(), e);
        }
    }

    /**
     * Find existing DIRECT room or create new one between two users
     */
    private Room findOrCreateDirectRoom(User user1, User user2) {
        return roomRepository.findDirectRoomBetweenUsers(user1.getId(), user2.getId())
                .orElseGet(() -> {
                    log.info("Creating new DIRECT room between {} and {} for SIP call",
                            user1.getUsername(), user2.getUsername());
                    var roomDTO = roomService.createDirectRoom(user1.getKeycloakId(), user2.getId());
                    return roomRepository.findById(roomDTO.getId())
                            .orElseThrow(() -> new RuntimeException("Failed to create DIRECT room"));
                });
    }

    /**
     * Get call history for the current user
     */
    @Transactional(readOnly = true)
    public Page<SipCallLogDTO> getCallHistory(String keycloakId, Pageable pageable) {
        User user = userService.findByKeycloakId(keycloakId);
        return callLogRepository.findCallHistoryForUser(user.getId(), pageable)
                .map(SipCallLogDTO::fromEntity);
    }

    /**
     * Get call history before a cursor (for infinite scroll)
     */
    @Transactional(readOnly = true)
    public List<SipCallLogDTO> getCallHistoryBeforeCursor(String keycloakId, Instant cursor, int size) {
        User user = userService.findByKeycloakId(keycloakId);
        return callLogRepository.findCallHistoryBeforeCursor(user.getId(), cursor, PageRequest.of(0, size))
                .stream()
                .map(SipCallLogDTO::fromEntity)
                .collect(Collectors.toList());
    }

    /**
     * Get call history after a cursor (for infinite scroll)
     */
    @Transactional(readOnly = true)
    public List<SipCallLogDTO> getCallHistoryAfterCursor(String keycloakId, Instant cursor, int size) {
        User user = userService.findByKeycloakId(keycloakId);
        List<SipCallLogDTO> calls = callLogRepository.findCallHistoryAfterCursor(user.getId(), cursor, PageRequest.of(0, size))
                .stream()
                .map(SipCallLogDTO::fromEntity)
                .collect(Collectors.toList());
        // Reverse to maintain descending order
        Collections.reverse(calls);
        return calls;
    }

    /**
     * Delete a call log (soft delete).
     * Also soft-deletes the associated system message for this user.
     */
    @Transactional
    public void deleteCallLog(String keycloakId, Long callId) {
        User user = userService.findByKeycloakId(keycloakId);
        SipCallLog callLog = callLogRepository.findById(callId)
                .orElseThrow(() -> new RuntimeException("Call log not found"));

        if (!callLog.getUser().getId().equals(user.getId())) {
            throw new RuntimeException("Call log not found");
        }

        callLog.setDeletedAt(Instant.now());
        callLogRepository.save(callLog);

        // Also soft-delete the associated system message for this user
        if (callLog.getSystemMessageId() != null) {
            messageService.deleteMessageForUser(callLog.getSystemMessageId(), user.getId());
        }

        log.info("SIP call log deleted: {} by user {}", callId, user.getUsername());
    }

    /**
     * Get missed calls count
     */
    @Transactional(readOnly = true)
    public long getMissedCallsCount(String keycloakId, Instant since) {
        User user = userService.findByKeycloakId(keycloakId);
        return callLogRepository.countMissedCallsSince(user.getId(), since);
    }

    /**
     * Get call logs with a specific phone number
     */
    @Transactional(readOnly = true)
    public List<SipCallLogDTO> getCallsWithPhoneNumber(String keycloakId, String phoneNumber) {
        User user = userService.findByKeycloakId(keycloakId);
        return callLogRepository.findCallsWithPhoneNumber(user.getId(), phoneNumber)
                .stream()
                .map(SipCallLogDTO::fromEntity)
                .collect(Collectors.toList());
    }
}
