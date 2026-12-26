package com.codelabr.chatserver.service;

import com.codelabr.chatserver.exception.AccessDeniedException;
import com.codelabr.chatserver.domain.*;
import com.codelabr.chatserver.dto.*;
import com.codelabr.chatserver.exception.StrangerCallsDisabledException;
import com.codelabr.chatserver.exception.UserBusyException;
import com.codelabr.chatserver.repository.*;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * Service for managing audio/video calls.
 * Handles call initiation, acceptance, rejection, and ending.
 *
 * <p>Every method that changes the state of a call or its participants locks the call row first
 * ({@code findByIdForUpdate}) and runs in READ COMMITTED, because both sides and the timeout job can act on the
 * same call at the same moment: the one that waited for the lock then sees what the other committed.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class CallService {

    private final CallRepository callRepository;
    private final CallParticipantRepository callParticipantRepository;
    private final RoomRepository roomRepository;
    private final RoomMembershipService roomMembershipService;
    private final FriendRepository friendRepository;
    private final UserSettingsRepository userSettingsRepository;
    private final SipCallLogRepository sipCallLogRepository;
    private final CallStateService callStateService;
    private final LiveKitService liveKitService;
    private final UserService userService;
    private final MessageService messageService;
    private final SimpMessagingTemplate messagingTemplate;

    private static final int DEFAULT_CALL_TIMEOUT_SECONDS = 30;

    /**
     * Initiate a call to another user in a direct room
     */
    @Transactional
    public CallDTO initiateCall(String keycloakId, CallInitiateRequest request) {
        User caller = userService.findByKeycloakId(keycloakId);
        Room room = roomRepository.findById(request.getRoomId())
                .orElseThrow(() -> new IllegalArgumentException("Room not found"));

        // 1:1 calls belong to DIRECT rooms; group rooms use GroupCallService
        if (room.getType() != Room.RoomType.DIRECT) {
            throw new IllegalStateException("Calls are only supported in direct message rooms");
        }

        // Validate caller is in the room
        if (!roomMembershipService.isMember(room.getId(), caller.getId())) {
            throw new IllegalStateException("User is not a participant of this room");
        }

        // Find the callee (the other participant in the direct room)
        User callee = room.getParticipants().stream()
                .filter(p -> !p.getId().equals(caller.getId()))
                .findFirst()
                .orElseThrow(() -> new IllegalStateException("Cannot find other participant in room"));

        // Check if caller and callee are friends, or if callee allows strangers to call
        if (friendRepository.isBlocked(caller.getId(), callee.getId())) {
            throw new AccessDeniedException("USER_BLOCKED", "You cannot call this user");
        }

        boolean areFriends = friendRepository.areFriends(caller.getId(), callee.getId());
        boolean isStrangerCall = !areFriends;

        if (isStrangerCall) {
            // Check if callee allows strangers to call
            UserSettings calleeSettings = userSettingsRepository.findByUserId(callee.getId()).orElse(null);
            boolean allowsStrangers = calleeSettings == null || Boolean.TRUE.equals(calleeSettings.getAllowStrangersToCall());

            if (!allowsStrangers) {
                throw new StrangerCallsDisabledException("This user does not accept calls from non-contacts");
            }
        }

        // Check if caller is already in a call
        if (callStateService.isUserInCall(caller.getId())) {
            throw new IllegalStateException("You are already in a call");
        }

        // Check if callee is already in a call (busy)
        if (callStateService.isUserInCall(callee.getId())) {
            throw new UserBusyException("User is busy in another call");
        }

        // Check if there's already an active call in this room
        if (callStateService.roomHasActiveCall(room.getId())) {
            throw new IllegalStateException("There is already an active call in this room");
        }

        // Create the call record
        Call call = Call.builder()
                .room(room)
                .caller(caller)
                .callee(callee)
                .type(request.getType())
                .status(Call.CallStatus.INITIATING)
                .livekitRoomName(liveKitService.generateCallRoomName(0L)) // Temporary, will update
                .build();

        call = callRepository.save(call);

        // Update LiveKit room name with actual call ID
        String livekitRoomName = liveKitService.generateCallRoomName(call.getId());
        call.setLivekitRoomName(livekitRoomName);
        call.setStatus(Call.CallStatus.RINGING);
        call = callRepository.save(call);

        // Create call participants
        CallParticipant callerParticipant = CallParticipant.builder()
                .call(call)
                .user(caller)
                .role(CallParticipant.ParticipantRole.INITIATOR)
                .status(CallParticipant.ParticipantStatus.JOINING)
                .audioEnabled(true)
                .videoEnabled(request.getType() == Call.CallType.VIDEO)
                .build();
        callParticipantRepository.save(callerParticipant);

        CallParticipant calleeParticipant = CallParticipant.builder()
                .call(call)
                .user(callee)
                .role(CallParticipant.ParticipantRole.PARTICIPANT)
                .status(CallParticipant.ParticipantStatus.RINGING)
                .build();
        callParticipantRepository.save(calleeParticipant);

        // Register call in Redis
        callStateService.registerActiveCall(call);

        // Get callee's call timeout setting
        int timeoutSeconds = getCallTimeoutForUser(callee.getId());
        callStateService.setCallTimeout(call.getId(), timeoutSeconds);

        // Generate LiveKit token for the caller
        boolean canPublishVideo = request.getType() == Call.CallType.VIDEO;
        String callerToken = liveKitService.generateCallToken(
                livekitRoomName, caller, request.getType(), canPublishVideo, true);

        // Notify the callee via STOMP (with the callee's alias for the caller, if any)
        CallEventDTO incomingCallEvent = buildIncomingCallEvent(call, isStrangerCall);
        sendCallEventAfterCommit(callee.getKeycloakId(), incomingCallEvent);

        log.info("Call {} initiated by {} to {} in room {} (type: {}, stranger: {})",
                call.getId(), caller.getUsername(), callee.getUsername(), room.getId(), request.getType(), isStrangerCall);

        return CallDTO.fromEntity(call, callerToken, liveKitService.getWsUrl());
    }

    /**
     * Accept an incoming call
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public CallDTO acceptCall(String keycloakId, Long callId) {
        User callee = userService.findByKeycloakId(keycloakId);
        Call call = callRepository.findByIdForUpdate(callId)
                .orElseThrow(() -> new IllegalArgumentException("Call not found"));

        // Validate callee
        if (!call.getCallee().getId().equals(callee.getId())) {
            throw new IllegalStateException("You are not the recipient of this call");
        }

        // Validate call status
        if (call.getStatus() != Call.CallStatus.RINGING) {
            throw new IllegalStateException("Call is not in ringing state");
        }

        // Update call status
        call.setStatus(Call.CallStatus.CONNECTING);
        call = callRepository.save(call);
        callStateService.updateCallStatus(callId, Call.CallStatus.CONNECTING);
        callStateService.clearCallTimeout(callId);

        // Update callee participant status
        CallParticipant calleeParticipant = callParticipantRepository
                .findByCallIdAndUserId(callId, callee.getId())
                .orElseThrow(() -> new IllegalStateException("Participant not found"));
        calleeParticipant.setStatus(CallParticipant.ParticipantStatus.JOINING);
        calleeParticipant.setJoinedAt(Instant.now());
        calleeParticipant.setAudioEnabled(true);
        calleeParticipant.setVideoEnabled(call.getType() == Call.CallType.VIDEO);
        callParticipantRepository.save(calleeParticipant);

        // Generate LiveKit token for the callee
        boolean canPublishVideo = call.getType() == Call.CallType.VIDEO;
        String calleeToken = liveKitService.generateCallToken(
                call.getLivekitRoomName(), callee, call.getType(), canPublishVideo, true);

        // Notify the caller
        sendCallEventAfterCommit(call.getCaller().getKeycloakId(),
                CallEventDTO.statusUpdate(call, CallEventDTO.CallEventType.CALL_ACCEPTED));

        log.info("Call {} accepted by {}", callId, callee.getUsername());

        return CallDTO.fromEntity(call, calleeToken, liveKitService.getWsUrl());
    }

    /**
     * Mark call as connected by keycloakId.
     * Both sides usually report at the same moment: the call row is locked so the reports run one after the
     * other, and READ COMMITTED lets the second one count the first one's participant (under the default
     * REPEATABLE READ its snapshot predates the other commit and the call would never become ACTIVE).
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void markCallConnectedByKeycloakId(String keycloakId, Long callId) {
        User user = userService.findByKeycloakId(keycloakId);
        markCallConnected(callId, user.getId());
    }

    /**
     * Mark call as connected (both parties have joined LiveKit)
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void markCallConnected(Long callId, Long userId) {
        Call call = callRepository.findByIdForUpdate(callId)
                .orElseThrow(() -> new IllegalArgumentException("Call not found"));

        CallParticipant participant = callParticipantRepository
                .findByCallIdAndUserId(callId, userId)
                .orElseThrow(() -> new IllegalStateException("Participant not found"));

        participant.setStatus(CallParticipant.ParticipantStatus.CONNECTED);
        if (participant.getJoinedAt() == null) {
            participant.setJoinedAt(Instant.now());
        }
        callParticipantRepository.save(participant);

        // Check if both participants are now connected
        long connectedCount = callParticipantRepository.countConnectedParticipants(callId);
        if (connectedCount >= 2 && call.getStatus() != Call.CallStatus.ACTIVE) {
            call.setStatus(Call.CallStatus.ACTIVE);
            call.setStartedAt(Instant.now());
            callRepository.save(call);
            callStateService.updateCallStatus(callId, Call.CallStatus.ACTIVE);

            // Notify both parties that call is now active
            sendCallEventAfterCommit(call.getCaller().getKeycloakId(),
                    CallEventDTO.statusUpdate(call, CallEventDTO.CallEventType.CALL_CONNECTED));
            sendCallEventAfterCommit(call.getCallee().getKeycloakId(),
                    CallEventDTO.statusUpdate(call, CallEventDTO.CallEventType.CALL_CONNECTED));

            log.info("Call {} is now active", callId);
        }
    }

    /**
     * Decline an incoming call
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void declineCall(String keycloakId, Long callId) {
        User callee = userService.findByKeycloakId(keycloakId);
        Call call = callRepository.findByIdForUpdate(callId)
                .orElseThrow(() -> new IllegalArgumentException("Call not found"));

        // Validate callee
        if (!call.getCallee().getId().equals(callee.getId())) {
            throw new IllegalStateException("You are not the recipient of this call");
        }

        // Validate call status
        if (call.getStatus() != Call.CallStatus.RINGING) {
            throw new IllegalStateException("Call is not in ringing state");
        }

        // End the call
        endCallInternal(call, Call.CallEndReason.CALLEE_DECLINED);

        // Notify the caller AFTER transaction commits to avoid race condition
        sendCallEventAfterCommit(call.getCaller().getKeycloakId(),
                CallEventDTO.statusUpdate(call, CallEventDTO.CallEventType.CALL_DECLINED));

        log.info("Call {} declined by {}", callId, callee.getUsername());
    }

    /**
     * Cancel an outgoing call (before it's answered)
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void cancelCall(String keycloakId, Long callId) {
        User caller = userService.findByKeycloakId(keycloakId);
        Call call = callRepository.findByIdForUpdate(callId)
                .orElseThrow(() -> new IllegalArgumentException("Call not found"));

        // Validate caller
        if (!call.getCaller().getId().equals(caller.getId())) {
            throw new IllegalStateException("You are not the initiator of this call");
        }

        // Validate call status
        if (call.getStatus() != Call.CallStatus.INITIATING && call.getStatus() != Call.CallStatus.RINGING) {
            throw new IllegalStateException("Call cannot be cancelled in current state");
        }

        // End the call
        endCallInternal(call, Call.CallEndReason.CALLER_CANCELLED);

        // Notify the callee AFTER transaction commits to avoid race condition
        sendCallEventAfterCommit(call.getCallee().getKeycloakId(),
                CallEventDTO.statusUpdate(call, CallEventDTO.CallEventType.CALL_CANCELLED));

        log.info("Call {} cancelled by {}", callId, caller.getUsername());
    }

    /**
     * End an active call
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void endCall(String keycloakId, Long callId) {
        User user = userService.findByKeycloakId(keycloakId);
        Call call = callRepository.findByIdForUpdate(callId)
                .orElseThrow(() -> new IllegalArgumentException("Call not found"));

        // Validate user is part of the call
        boolean isCaller = call.getCaller().getId().equals(user.getId());
        boolean isCallee = call.getCallee().getId().equals(user.getId());
        if (!isCaller && !isCallee) {
            throw new IllegalStateException("You are not a participant of this call");
        }

        // Determine end reason
        Call.CallEndReason reason = isCaller ? Call.CallEndReason.CALLER_ENDED : Call.CallEndReason.CALLEE_ENDED;

        // End the call
        endCallInternal(call, reason);

        // Notify the other party AFTER transaction commits to avoid race condition
        // where the recipient fetches call history before the transaction is committed
        String otherUserKeycloakId = isCaller
                ? call.getCallee().getKeycloakId()
                : call.getCaller().getKeycloakId();
        CallEventDTO event = CallEventDTO.callEnded(call);
        sendCallEventAfterCommit(otherUserKeycloakId, event);

        log.info("Call {} ended by {}", callId, user.getUsername());
    }

    /**
     * Internal method to end a call
     */
    private void endCallInternal(Call call, Call.CallEndReason reason) {
        // Guard against double execution (race between cancel/decline and timeout scheduler)
        if (call.getEndedAt() != null) {
            log.warn("Call {} already ended (status={}), skipping duplicate endCallInternal with reason={}",
                    call.getId(), call.getStatus(), reason);
            return;
        }

        call.setEndedAt(Instant.now());
        call.setEndReason(reason);

        // Calculate duration if call was active
        if (call.getStartedAt() != null) {
            long durationSeconds = Duration.between(call.getStartedAt(), call.getEndedAt()).getSeconds();
            call.setDurationSeconds(durationSeconds);
            call.setStatus(Call.CallStatus.ENDED);
        } else {
            // Call was never connected
            switch (reason) {
                case CALLEE_DECLINED -> call.setStatus(Call.CallStatus.DECLINED);
                case TIMEOUT -> call.setStatus(Call.CallStatus.MISSED);
                case CALLEE_BUSY -> call.setStatus(Call.CallStatus.BUSY);
                case CALLER_CANCELLED -> call.setStatus(Call.CallStatus.CANCELLED);
                default -> call.setStatus(Call.CallStatus.ENDED);
            }
        }

        log.info("Ending call {} with status {} and reason {}. startedAt={}",
                call.getId(), call.getStatus(), reason, call.getStartedAt());
        Call savedCall = callRepository.save(call);
        log.info("Call {} saved with status {}, caller={}, callee={}, deletedByCaller={}, deletedByCallee={}",
                savedCall.getId(), savedCall.getStatus(),
                savedCall.getCaller().getId(), savedCall.getCallee().getId(),
                savedCall.getDeletedByCallerAt(), savedCall.getDeletedByCalleeAt());

        // Verify the call can be retrieved by ID immediately after save
        callRepository.findById(savedCall.getId()).ifPresentOrElse(
                verifiedCall -> log.info("VERIFIED: Call {} exists with status {}",
                        verifiedCall.getId(), verifiedCall.getStatus()),
                () -> log.error("ERROR: Call {} NOT FOUND immediately after save!", savedCall.getId())
        );

        // Update participant statuses using bulk update to avoid optimistic locking issues
        // This is safe for concurrent calls since it only updates participants not already LEFT
        callParticipantRepository.markAllParticipantsAsLeft(call.getId(), Instant.now());

        // Remove from Redis
        callStateService.removeActiveCall(call);

        // Create system message in chat
        createCallSystemMessage(call);
    }

    /**
     * Create a system message in the chat for the call
     * Sends structured data for frontend i18n support
     */
    private void createCallSystemMessage(Call call) {
        try {
            // Build structured call data for frontend translation
            java.util.Map<String, Object> callData = new java.util.HashMap<>();
            callData.put("callId", call.getId());
            callData.put("callType", call.getType().name()); // VIDEO or AUDIO
            callData.put("status", call.getStatus().name()); // ENDED, MISSED, DECLINED
            callData.put("callerId", call.getCaller().getId());
            callData.put("callerName", call.getCaller().getDisplayName() != null
                    ? call.getCaller().getDisplayName()
                    : call.getCaller().getUsername());

            if (call.getDurationSeconds() != null && call.getDurationSeconds() > 0) {
                callData.put("durationSeconds", call.getDurationSeconds());
            }

            Long messageId = messageService.sendCallSystemMessage(
                    call.getRoom().getId(),
                    callData,
                    call.getCaller().getId()
            );

            // Store the system message ID in the call for later deletion
            call.setSystemMessageId(messageId);
            callRepository.save(call);
        } catch (Exception e) {
            log.error("Failed to create call system message for call {}: {}", call.getId(), e.getMessage());
        }
    }

    /**
     * Get call history for a user
     */
    @Transactional(readOnly = true)
    public Page<CallDTO> getCallHistory(String keycloakId, int page, int size, String sort) {
        User user = userService.findByKeycloakId(keycloakId);
        org.springframework.data.domain.Sort sorting = "asc".equalsIgnoreCase(sort)
            ? org.springframework.data.domain.Sort.by("createdAt").ascending()
            : org.springframework.data.domain.Sort.by("createdAt").descending();
        Pageable pageable = PageRequest.of(page, size, sorting);
        Page<Call> calls = callRepository.findCallHistoryForUser(user.getId(), pageable);
        return calls.map(CallDTO::forHistory);
    }

    /**
     * Get call history before a cursor (for loading older items)
     */
    @Transactional(readOnly = true)
    public List<CallDTO> getCallHistoryBeforeCursor(String keycloakId, Instant cursor, int limit) {
        User user = userService.findByKeycloakId(keycloakId);
        Pageable pageable = PageRequest.of(0, limit);
        List<Call> calls = callRepository.findCallHistoryBeforeCursor(user.getId(), cursor, pageable);
        return calls.stream().map(CallDTO::forHistory).toList();
    }

    /**
     * Get call history after a cursor (for loading newer items)
     */
    @Transactional(readOnly = true)
    public List<CallDTO> getCallHistoryAfterCursor(String keycloakId, Instant cursor, int limit) {
        User user = userService.findByKeycloakId(keycloakId);
        Pageable pageable = PageRequest.of(0, limit);
        List<Call> calls = callRepository.findCallHistoryAfterCursor(user.getId(), cursor, pageable);
        // Reverse to maintain DESC order (newest first)
        List<Call> reversed = new java.util.ArrayList<>(calls);
        java.util.Collections.reverse(reversed);
        return reversed.stream().map(CallDTO::forHistory).toList();
    }

    /**
     * Soft delete a call log entry for the current user
     * Also deletes the associated system message in the chat
     */
    @Transactional
    public void deleteCallLog(String keycloakId, Long callId) {
        User user = userService.findByKeycloakId(keycloakId);
        Call call = callRepository.findById(callId)
                .orElseThrow(() -> new IllegalArgumentException("Call not found"));

        // Verify user is a participant
        boolean isCaller = call.getCaller().getId().equals(user.getId());
        boolean isCallee = call.getCallee().getId().equals(user.getId());
        if (!isCaller && !isCallee) {
            throw new IllegalStateException("You are not a participant of this call");
        }

        // Soft delete for this user
        if (isCaller) {
            call.setDeletedByCallerAt(Instant.now());
        } else {
            call.setDeletedByCalleeAt(Instant.now());
        }
        callRepository.save(call);

        // Also soft delete the associated system message for this user
        if (call.getSystemMessageId() != null) {
            messageService.deleteMessageForUser(call.getSystemMessageId(), user.getId());
        }

        log.info("Call log {} soft-deleted by user {}", callId, user.getUsername());
    }

    /**
     * Get active call for a user (for rejoin after refresh)
     */
    @Transactional(readOnly = true)
    public Optional<CallDTO> getActiveCall(String keycloakId) {
        User user = userService.findByKeycloakId(keycloakId);

        Optional<Long> activeCallId = callStateService.getUserActiveCallId(user.getId());
        if (activeCallId.isEmpty()) {
            return Optional.empty();
        }

        // The caller gets a ringing call back too (outgoing dialog after a refresh); the callee only
        // rejoins once accepted, a ringing call is offered to the callee by getIncomingCall instead
        return callRepository.findById(activeCallId.get())
                .filter(call -> call.getStatus() == Call.CallStatus.ACTIVE ||
                                call.getStatus() == Call.CallStatus.CONNECTING ||
                                (call.getStatus() == Call.CallStatus.RINGING
                                        && call.getCaller().getId().equals(user.getId())))
                .map(call -> {
                    String token = liveKitService.generateRejoinToken(call.getLivekitRoomName(), user);
                    return CallDTO.fromEntity(call, token, liveKitService.getWsUrl());
                });
    }

    /**
     * The call that is still ringing for this user as callee, as the INCOMING_CALL event, so a
     * client that missed the STOMP event (page refresh, reconnect) can show it again.
     */
    @Transactional(readOnly = true)
    public Optional<CallEventDTO> getIncomingCall(String keycloakId) {
        User user = userService.findByKeycloakId(keycloakId);

        return callStateService.getUserActiveCallId(user.getId())
                .flatMap(callRepository::findById)
                .filter(call -> call.getStatus() == Call.CallStatus.RINGING)
                .filter(call -> call.getCallee().getId().equals(user.getId()))
                .filter(call -> !callStateService.hasCallTimedOut(call.getId()))
                .map(call -> buildIncomingCallEvent(call,
                        !friendRepository.areFriends(call.getCaller().getId(), user.getId())));
    }

    private CallEventDTO buildIncomingCallEvent(Call call, boolean isStrangerCall) {
        CallEventDTO event = CallEventDTO.incomingCall(call, isStrangerCall);
        String callerNickname = null;
        try {
            callerNickname = friendRepository
                    .findByUserIdAndFriendId(call.getCallee().getId(), call.getCaller().getId())
                    .map(Friend::getNickname)
                    .filter(nickname -> !nickname.isBlank())
                    .orElse(null);
        } catch (Exception e) {
            log.warn("[CallService] Failed to look up friend nickname: {}", e.getMessage());
        }
        if (callerNickname != null && event.getCaller() != null) {
            event.getCaller().setNickname(callerNickname);
        }
        return event;
    }

    /**
     * Check if user can make a call in a room
     */
    @Transactional(readOnly = true)
    public CallEligibilityDTO checkCallEligibility(String keycloakId, Long roomId) {
        User user = userService.findByKeycloakId(keycloakId);
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new IllegalArgumentException("Room not found"));

        // Same membership rule as initiateCall: the check must not reveal anything about other people's rooms
        if (!roomMembershipService.isMember(room.getId(), user.getId())) {
            throw new IllegalStateException("User is not a participant of this room");
        }

        // Check if user is in an active call
        if (callStateService.isUserInCall(user.getId())) {
            return CallEligibilityDTO.notEligible("You are already in a call");
        }

        // Check room type
        if (room.getType() != Room.RoomType.DIRECT) {
            return CallEligibilityDTO.notEligible("Calls are only available in direct messages");
        }

        // Find the other participant
        User otherUser = room.getParticipants().stream()
                .filter(p -> !p.getId().equals(user.getId()))
                .findFirst()
                .orElse(null);

        if (otherUser == null) {
            return CallEligibilityDTO.notEligible("Cannot find other participant");
        }

        if (friendRepository.isBlocked(user.getId(), otherUser.getId())) {
            return CallEligibilityDTO.notEligible("You cannot call this user");
        }

        // Check if they are friends or if other user allows strangers to call
        boolean areFriends = friendRepository.areFriends(user.getId(), otherUser.getId());
        if (!areFriends) {
            // Check if other user allows strangers to call
            UserSettings otherUserSettings = userSettingsRepository.findByUserId(otherUser.getId()).orElse(null);
            boolean allowsStrangers = otherUserSettings == null || Boolean.TRUE.equals(otherUserSettings.getAllowStrangersToCall());

            if (!allowsStrangers) {
                return CallEligibilityDTO.strangerCallsDisabled();
            }
        }

        // Check if other user is in a call
        if (callStateService.isUserInCall(otherUser.getId())) {
            return CallEligibilityDTO.notEligible("User is busy in another call");
        }

        return CallEligibilityDTO.eligible();
    }

    /**
     * Update media state for a participant
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void updateMediaState(String keycloakId, Long callId, Boolean audioEnabled, Boolean videoEnabled, Boolean screenSharing) {
        User user = userService.findByKeycloakId(keycloakId);
        Call call = callRepository.findByIdForUpdate(callId)
                .orElseThrow(() -> new IllegalArgumentException("Call not found"));

        CallParticipant participant = callParticipantRepository
                .findByCallIdAndUserId(callId, user.getId())
                .orElseThrow(() -> new IllegalStateException("You are not a participant of this call"));

        if (audioEnabled != null) {
            participant.setAudioEnabled(audioEnabled);
        }
        if (videoEnabled != null) {
            participant.setVideoEnabled(videoEnabled);
            // Track if video was enabled during the call
            if (videoEnabled) {
                if (!call.getVideoEnabled()) {
                    call.setVideoEnabled(true);
                    callRepository.save(call);
                }
            }
        }
        if (screenSharing != null) {
            // Check if someone else is already screen sharing
            if (screenSharing) {
                List<CallParticipant> screenSharers = callParticipantRepository.findScreenSharingParticipants(callId);
                if (!screenSharers.isEmpty() && !screenSharers.get(0).getUser().getId().equals(user.getId())) {
                    throw new IllegalStateException("Another participant is already sharing their screen");
                }
            }
            participant.setScreenSharing(screenSharing);
            // Track if screen sharing was used
            if (screenSharing) {
                if (!call.getScreenShareUsed()) {
                    call.setScreenShareUsed(true);
                    callRepository.save(call);
                }
            }
        }

        callParticipantRepository.save(participant);

        // Notify other participant
        String otherUserKeycloakId = call.getCaller().getId().equals(user.getId())
                ? call.getCallee().getKeycloakId()
                : call.getCaller().getKeycloakId();

        CallEventDTO.CallEventType eventType;
        if (screenSharing != null) {
            eventType = screenSharing
                    ? CallEventDTO.CallEventType.SCREEN_SHARE_STARTED
                    : CallEventDTO.CallEventType.SCREEN_SHARE_STOPPED;
        } else if (videoEnabled != null) {
            eventType = CallEventDTO.CallEventType.VIDEO_TOGGLED;
        } else {
            eventType = CallEventDTO.CallEventType.AUDIO_TOGGLED;
        }

        sendCallEventAfterCommit(otherUserKeycloakId, CallEventDTO.mediaToggle(
                callId, user.getId(), eventType, audioEnabled, videoEnabled, screenSharing));
    }

    /**
     * Request video upgrade during an audio call
     */
    @Transactional
    public void requestVideoUpgrade(String keycloakId, Long callId) {
        User user = userService.findByKeycloakId(keycloakId);
        Call call = callRepository.findById(callId)
                .orElseThrow(() -> new IllegalArgumentException("Call not found"));

        // Validate user is in the call
        boolean isCaller = call.getCaller().getId().equals(user.getId());
        boolean isCallee = call.getCallee().getId().equals(user.getId());
        if (!isCaller && !isCallee) {
            throw new IllegalStateException("You are not a participant of this call");
        }

        // Notify other participant
        String otherUserKeycloakId = isCaller
                ? call.getCallee().getKeycloakId()
                : call.getCaller().getKeycloakId();

        CallEventDTO event = CallEventDTO.builder()
                .eventType(CallEventDTO.CallEventType.VIDEO_UPGRADE_REQUEST)
                .callId(callId)
                .userId(user.getId())
                .timestamp(Instant.now())
                .build();

        sendCallEvent(otherUserKeycloakId, event);
        log.info("Video upgrade requested by {} for call {}", user.getUsername(), callId);
    }

    /**
     * Respond to video upgrade request
     */
    @Transactional
    public void respondToVideoUpgrade(String keycloakId, Long callId, boolean accept) {
        User user = userService.findByKeycloakId(keycloakId);
        Call call = callRepository.findById(callId)
                .orElseThrow(() -> new IllegalArgumentException("Call not found"));

        // Validate user is in the call
        boolean isCaller = call.getCaller().getId().equals(user.getId());
        boolean isCallee = call.getCallee().getId().equals(user.getId());
        if (!isCaller && !isCallee) {
            throw new IllegalStateException("You are not a participant of this call");
        }

        // Notify other participant
        String otherUserKeycloakId = isCaller
                ? call.getCallee().getKeycloakId()
                : call.getCaller().getKeycloakId();

        CallEventDTO.CallEventType eventType = accept
                ? CallEventDTO.CallEventType.VIDEO_UPGRADE_ACCEPTED
                : CallEventDTO.CallEventType.VIDEO_UPGRADE_DECLINED;

        CallEventDTO event = CallEventDTO.builder()
                .eventType(eventType)
                .callId(callId)
                .userId(user.getId())
                .timestamp(Instant.now())
                .build();

        sendCallEvent(otherUserKeycloakId, event);
        log.info("Video upgrade {} by {} for call {}", accept ? "accepted" : "declined", user.getUsername(), callId);
    }

    /**
     * Handle user reconnecting to a call
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void handleReconnecting(String keycloakId, Long callId) {
        User user = userService.findByKeycloakId(keycloakId);
        Call call = callRepository.findByIdForUpdate(callId)
                .orElseThrow(() -> new IllegalArgumentException("Call not found"));

        CallParticipant participant = callParticipantRepository
                .findByCallIdAndUserId(callId, user.getId())
                .orElseThrow(() -> new IllegalStateException("You are not a participant of this call"));

        participant.setStatus(CallParticipant.ParticipantStatus.RECONNECTING);
        callParticipantRepository.save(participant);

        callStateService.setReconnecting(user.getId(), callId);

        // Notify other participant
        String otherUserKeycloakId = call.getCaller().getId().equals(user.getId())
                ? call.getCallee().getKeycloakId()
                : call.getCaller().getKeycloakId();

        CallEventDTO event = CallEventDTO.builder()
                .eventType(CallEventDTO.CallEventType.PARTICIPANT_RECONNECTING)
                .callId(callId)
                .userId(user.getId())
                .timestamp(Instant.now())
                .build();

        sendCallEventAfterCommit(otherUserKeycloakId, event);
        log.info("User {} is reconnecting to call {}", user.getUsername(), callId);
    }

    /**
     * Handle user reconnected to a call
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void handleReconnected(String keycloakId, Long callId) {
        User user = userService.findByKeycloakId(keycloakId);
        Call call = callRepository.findByIdForUpdate(callId)
                .orElseThrow(() -> new IllegalArgumentException("Call not found"));

        CallParticipant participant = callParticipantRepository
                .findByCallIdAndUserId(callId, user.getId())
                .orElseThrow(() -> new IllegalStateException("You are not a participant of this call"));

        participant.setStatus(CallParticipant.ParticipantStatus.CONNECTED);
        callParticipantRepository.save(participant);

        callStateService.clearReconnecting(user.getId(), callId);

        // Notify other participant
        String otherUserKeycloakId = call.getCaller().getId().equals(user.getId())
                ? call.getCallee().getKeycloakId()
                : call.getCaller().getKeycloakId();

        CallEventDTO event = CallEventDTO.builder()
                .eventType(CallEventDTO.CallEventType.PARTICIPANT_RECONNECTED)
                .callId(callId)
                .userId(user.getId())
                .timestamp(Instant.now())
                .build();

        sendCallEventAfterCommit(otherUserKeycloakId, event);
        log.info("User {} reconnected to call {}", user.getUsername(), callId);
    }

    /**
     * Send a call event to the user's personal STOMP queue.
     */
    private void sendCallEvent(String keycloakId, CallEventDTO event) {
        WebSocketMessage wsMessage = WebSocketMessage.builder()
                .type(WebSocketMessage.MessageType.CALL_EVENT)
                .timestamp(Instant.now())
                .data(event)
                .build();
        messagingTemplate.convertAndSendToUser(keycloakId, "/queue/calls", wsMessage);
    }

    /**
     * Send a call event via WebSocket AFTER the current transaction commits.
     * This prevents race conditions where the recipient fetches data before the transaction is committed.
     */
    private void sendCallEventAfterCommit(String keycloakId, CallEventDTO event) {
        org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(
                new org.springframework.transaction.support.TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        sendCallEvent(keycloakId, event);
                    }
                }
        );
    }

    /**
     * Get call timeout setting for a user
     */
    private int getCallTimeoutForUser(Long userId) {
        // TODO: Get from user settings when implemented
        return DEFAULT_CALL_TIMEOUT_SECONDS;
    }

    /**
     * Scheduled task to handle call timeouts
     */
    @Scheduled(fixedRate = 5000) // Run every 5 seconds
    @SchedulerLock(name = "call-timeouts", lockAtMostFor = "PT4S")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void checkCallTimeouts() {
        Set<String> timedOutCallIds = callStateService.getTimedOutCalls();
        for (String callIdStr : timedOutCallIds) {
            try {
                Long callId = Long.parseLong(callIdStr);
                Call call = callRepository.findByIdForUpdate(callId).orElse(null);

                if (call != null && call.getStatus() == Call.CallStatus.RINGING) {
                    log.info("Call {} timed out", callId);
                    endCallInternal(call, Call.CallEndReason.TIMEOUT);

                    // Notify callee that they missed the call (for missed call badge)
                    // Use sendCallEventAfterCommit to avoid race condition
                    sendCallEventAfterCommit(call.getCallee().getKeycloakId(),
                            CallEventDTO.statusUpdate(call, CallEventDTO.CallEventType.CALL_MISSED));

                    // Also notify caller that the call wasn't answered
                    sendCallEventAfterCommit(call.getCaller().getKeycloakId(),
                            CallEventDTO.statusUpdate(call, CallEventDTO.CallEventType.CALL_ENDED));
                }
            } catch (Exception e) {
                log.error("Error handling call timeout for {}: {}", callIdStr, e.getMessage());
            }
        }
    }

    // ============ DTO for call eligibility check ============

    @lombok.Data
    @lombok.Builder
    @lombok.NoArgsConstructor
    @lombok.AllArgsConstructor
    public static class CallEligibilityDTO {
        private boolean eligible;
        private boolean friendshipRequired;
        private boolean strangerCallsDisabled;
        private Long targetUserId;
        private String targetUserName;
        private String message;

        public static CallEligibilityDTO eligible() {
            return CallEligibilityDTO.builder()
                    .eligible(true)
                    .build();
        }

        public static CallEligibilityDTO notEligible(String message) {
            return CallEligibilityDTO.builder()
                    .eligible(false)
                    .message(message)
                    .build();
        }

        public static CallEligibilityDTO friendshipRequired(Long userId, String userName) {
            return CallEligibilityDTO.builder()
                    .eligible(false)
                    .friendshipRequired(true)
                    .targetUserId(userId)
                    .targetUserName(userName)
                    .message("You can only call friends. Send a friend request first.")
                    .build();
        }

        public static CallEligibilityDTO strangerCallsDisabled() {
            return CallEligibilityDTO.builder()
                    .eligible(false)
                    .strangerCallsDisabled(true)
                    .message("This user does not accept calls from non-contacts")
                    .build();
        }
    }

    // ==================== UNIFIED CALL HISTORY ====================

    /**
     * Get unified call history (both in-app calls and SIP calls) merged and sorted by createdAt
     */
    @Transactional(readOnly = true)
    public List<UnifiedCallDTO> getUnifiedCallHistory(String keycloakId, int limit) {
        User user = userService.findByKeycloakId(keycloakId);
        log.info("Getting unified call history for user {} (id={})", user.getUsername(), user.getId());

        // DEBUG: Check all calls for this user regardless of status
        List<Call> allCalls = callRepository.findAllCallsForUserDebug(user.getId());
        log.info("DEBUG: Found {} total calls (any status) for user {}", allCalls.size(), user.getId());
        for (Call call : allCalls) {
            log.info("DEBUG Call: id={}, status={}, caller={}, callee={}, deletedByCaller={}, deletedByCallee={}, createdAt={}",
                    call.getId(), call.getStatus(), call.getCaller().getId(), call.getCallee().getId(),
                    call.getDeletedByCallerAt(), call.getDeletedByCalleeAt(), call.getCreatedAt());
        }

        // Get in-app calls (filtered by status and deletion)
        Pageable pageable = PageRequest.of(0, limit, org.springframework.data.domain.Sort.by("createdAt").descending());
        List<Call> appCalls = callRepository.findCallHistoryForUser(user.getId(), pageable).getContent();
        log.info("Found {} APP calls (filtered) for user {}", appCalls.size(), user.getId());
        for (Call call : appCalls) {
            log.info("Filtered APP Call: id={}, status={}, caller={}, callee={}, createdAt={}",
                    call.getId(), call.getStatus(), call.getCaller().getId(), call.getCallee().getId(), call.getCreatedAt());
        }

        // Get SIP calls
        List<SipCallLog> sipCalls = sipCallLogRepository.findCallHistoryForUser(user.getId(), pageable).getContent();
        log.info("Found {} SIP calls for user {}", sipCalls.size(), user.getId());

        // Convert to unified DTOs
        List<UnifiedCallDTO> unified = new java.util.ArrayList<>();

        for (Call call : appCalls) {
            unified.add(UnifiedCallDTO.fromAppCall(call, user.getId()));
        }

        for (SipCallLog sipCall : sipCalls) {
            unified.add(UnifiedCallDTO.fromSipCall(sipCall));
        }

        // Sort by createdAt descending (newest first)
        unified.sort((a, b) -> b.getCreatedAt().compareTo(a.getCreatedAt()));

        // Limit the results
        if (unified.size() > limit) {
            unified = unified.subList(0, limit);
        }

        return unified;
    }

    /**
     * Get unified call history before a cursor (for loading older items in infinite scroll)
     */
    @Transactional(readOnly = true)
    public List<UnifiedCallDTO> getUnifiedCallHistoryBeforeCursor(String keycloakId, Instant cursor, int limit) {
        User user = userService.findByKeycloakId(keycloakId);
        Pageable pageable = PageRequest.of(0, limit);

        // Get app calls before cursor
        List<Call> appCalls = callRepository.findCallHistoryBeforeCursor(user.getId(), cursor, pageable);

        // Get SIP calls before cursor
        List<SipCallLog> sipCalls = sipCallLogRepository.findCallHistoryBeforeCursor(user.getId(), cursor, pageable);

        // Convert and merge
        List<UnifiedCallDTO> unified = new java.util.ArrayList<>();

        for (Call call : appCalls) {
            unified.add(UnifiedCallDTO.fromAppCall(call, user.getId()));
        }

        for (SipCallLog sipCall : sipCalls) {
            unified.add(UnifiedCallDTO.fromSipCall(sipCall));
        }

        // Sort by createdAt descending
        unified.sort((a, b) -> b.getCreatedAt().compareTo(a.getCreatedAt()));

        // Limit results
        if (unified.size() > limit) {
            unified = unified.subList(0, limit);
        }

        return unified;
    }

    /**
     * Get unified call history after a cursor (for loading newer items in infinite scroll)
     */
    @Transactional(readOnly = true)
    public List<UnifiedCallDTO> getUnifiedCallHistoryAfterCursor(String keycloakId, Instant cursor, int limit) {
        User user = userService.findByKeycloakId(keycloakId);
        Pageable pageable = PageRequest.of(0, limit);

        // Get app calls after cursor
        List<Call> appCalls = callRepository.findCallHistoryAfterCursor(user.getId(), cursor, pageable);

        // Get SIP calls after cursor
        List<SipCallLog> sipCalls = sipCallLogRepository.findCallHistoryAfterCursor(user.getId(), cursor, pageable);

        // Convert and merge
        List<UnifiedCallDTO> unified = new java.util.ArrayList<>();

        for (Call call : appCalls) {
            unified.add(UnifiedCallDTO.fromAppCall(call, user.getId()));
        }

        for (SipCallLog sipCall : sipCalls) {
            unified.add(UnifiedCallDTO.fromSipCall(sipCall));
        }

        // Sort by createdAt ascending first (oldest first from the "after" set)
        unified.sort((a, b) -> a.getCreatedAt().compareTo(b.getCreatedAt()));

        // Limit results
        if (unified.size() > limit) {
            unified = unified.subList(0, limit);
        }

        // Reverse to maintain DESC order (newest first) for display
        java.util.Collections.reverse(unified);

        return unified;
    }
}
