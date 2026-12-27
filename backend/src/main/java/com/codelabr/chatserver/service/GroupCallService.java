package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.*;
import com.codelabr.chatserver.dto.*;
import com.codelabr.chatserver.exception.ConflictException;
import com.codelabr.chatserver.repository.*;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Service for managing group audio/video calls.
 * Handles call initiation, joining, leaving, and ending for group rooms.
 *
 * <p>Participants join and leave at the same moment, and a hang-up also arrives as a LiveKit webhook. Every method
 * that changes a call or its participants therefore locks the call row first ({@code findByIdForUpdate}) and runs
 * in READ COMMITTED, so the request that waited for the lock sees what the previous one committed (under the
 * default REPEATABLE READ its snapshot could predate that commit).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class GroupCallService {

    private final GroupCallRepository groupCallRepository;
    private final GroupCallParticipantRepository participantRepository;
    private final RoomRepository roomRepository;
    private final RoomMembershipService roomMembershipService;
    private final UserRepository userRepository;
    private final LiveKitService liveKitService;
    private final UserService userService;
    private final PresenceService presenceService;
    private final MessageService messageService;
    private final SimpMessagingTemplate messagingTemplate;
    private final RedisTemplate<String, String> redisTemplate;

    private static final int GROUP_CALL_RING_TIMEOUT_SECONDS = 60;
    private static final String GROUP_CALL_TIMEOUT_PREFIX = "groupcall:timeout:";
    private static final String GROUP_CALL_ACTIVE_PREFIX = "groupcall:active:";
    private static final String GROUP_CALL_INVITATION_PREFIX = "groupcall:invitation:";
    private static final int GROUP_CALL_INVITATION_TTL_SECONDS = 30;

    /**
     * Start a new group call in a room
     */
    @Transactional
    public GroupCallDTO startGroupCall(String keycloakId, Long roomId, GroupCall.CallType type) {
        User caller = userService.findByKeycloakId(keycloakId);
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new IllegalArgumentException("Room not found"));

        // Validate room type - only GROUP rooms
        if (room.getType() != Room.RoomType.GROUP) {
            throw new IllegalStateException("Group calls are only supported in group rooms");
        }

        // Validate caller is in the room
        if (!roomMembershipService.isMember(roomId, caller.getId())) {
            throw new IllegalStateException("You are not a member of this room");
        }

        // Check if there's already an active call in this room
        Optional<GroupCall> existingCall = groupCallRepository.findActiveCallByRoomId(roomId);
        if (existingCall.isPresent()) {
            throw new IllegalStateException("There is already an active call in this room");
        }

        // Check if caller is already in another group call
        if (participantRepository.isUserInActiveCall(caller.getId())) {
            throw new IllegalStateException("You are already in a group call");
        }

        // Create the group call
        String livekitRoomName = "groupcall-" + roomId + "-" + System.currentTimeMillis();
        GroupCall groupCall = GroupCall.builder()
                .room(room)
                .startedBy(caller)
                .type(type)
                .status(GroupCall.GroupCallStatus.RINGING)
                .livekitRoomName(livekitRoomName)
                .build();
        groupCall = groupCallRepository.save(groupCall);

        // Add caller as first participant (JOINED)
        GroupCallParticipant callerParticipant = GroupCallParticipant.builder()
                .groupCall(groupCall)
                .user(caller)
                .status(GroupCallParticipant.ParticipantStatus.JOINED)
                .joinedAt(Instant.now())
                .build();
        participantRepository.save(callerParticipant);

        // Get all other room members
        List<User> roomMembers = room.getParticipants().stream()
                .filter(u -> !u.getId().equals(caller.getId()))
                .collect(Collectors.toList());

        // Create RINGING participants for online members
        List<User> onlineMembers = new ArrayList<>();
        for (User member : roomMembers) {
            if (presenceService.isOnline(member.getId())) {
                // Check if member is already in another call
                if (!participantRepository.isUserInActiveCall(member.getId())) {
                    GroupCallParticipant participant = GroupCallParticipant.builder()
                            .groupCall(groupCall)
                            .user(member)
                            .status(GroupCallParticipant.ParticipantStatus.RINGING)
                            .build();
                    participantRepository.save(participant);
                    onlineMembers.add(member);
                }
            }
        }

        // Register call in Redis and set timeout
        registerActiveGroupCall(groupCall);
        setGroupCallTimeout(groupCall.getId(), GROUP_CALL_RING_TIMEOUT_SECONDS);

        // Generate LiveKit token for caller
        boolean canPublishVideo = type == GroupCall.CallType.VIDEO;
        String callerToken = liveKitService.generateCallToken(
                livekitRoomName, caller,
                type == GroupCall.CallType.VIDEO ? Call.CallType.VIDEO : Call.CallType.AUDIO,
                canPublishVideo, true);

        // Notify online members about incoming call
        GroupCallDTO callDTO = GroupCallDTO.fromEntity(groupCall);
        for (User member : onlineMembers) {
            sendGroupCallEvent(member.getKeycloakId(), GroupCallEventDTO.incomingCall(groupCall, caller));
        }

        log.info("Group call {} started by {} in room {} (type: {}, notified {} members)",
                groupCall.getId(), caller.getUsername(), roomId, type, onlineMembers.size());

        return GroupCallDTO.fromEntity(groupCall, callerToken, liveKitService.getWsUrl());
    }

    /**
     * Join an existing group call
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public GroupCallDTO joinGroupCall(String keycloakId, Long callId) {
        User user = userService.findByKeycloakId(keycloakId);
        log.info("User {} attempting to join group call {}", user.getUsername(), callId);

        GroupCall groupCall = groupCallRepository.findByIdForUpdate(callId)
                .orElseThrow(() -> {
                    log.warn("Group call {} not found", callId);
                    return new IllegalArgumentException("Group call not found");
                });

        log.info("Group call {} status: {}", callId, groupCall.getStatus());

        // Validate call is still active
        if (groupCall.getStatus() == GroupCall.GroupCallStatus.ENDED) {
            log.warn("Cannot join group call {} - call has ended", callId);
            throw new IllegalStateException("This call has ended");
        }

        // Validate user is in the room
        if (!roomMembershipService.isMember(groupCall.getRoom().getId(), user.getId())) {
            log.warn("User {} is not a member of room {}", user.getUsername(), groupCall.getRoom().getId());
            throw new IllegalStateException("You are not a member of this room");
        }

        // Check if user is already in another group call
        Optional<GroupCallParticipant> existingParticipation = participantRepository.findActiveCallForUser(user.getId());
        if (existingParticipation.isPresent() && !existingParticipation.get().getGroupCall().getId().equals(callId)) {
            log.warn("User {} is already in group call {}", user.getUsername(), existingParticipation.get().getGroupCall().getId());
            throw new IllegalStateException("You are already in another group call");
        }

        // Find or create participant record
        Optional<GroupCallParticipant> existingParticipant = participantRepository.findByCallIdAndUserId(callId, user.getId());
        GroupCallParticipant participant;

        if (existingParticipant.isPresent()) {
            participant = existingParticipant.get();
            log.info("Found existing participant for user {} with status {}", user.getUsername(), participant.getStatus());
            // Only allow joining if not already joined or if previously left
            if (participant.getStatus() == GroupCallParticipant.ParticipantStatus.JOINED) {
                // Already in call, just return current state with new token
                log.info("User {} already joined, returning new token", user.getUsername());
                String token = liveKitService.generateCallToken(
                        groupCall.getLivekitRoomName(), user,
                        groupCall.getType() == GroupCall.CallType.VIDEO ? Call.CallType.VIDEO : Call.CallType.AUDIO,
                        groupCall.getType() == GroupCall.CallType.VIDEO, true);
                return GroupCallDTO.fromEntity(groupCall, token, liveKitService.getWsUrl());
            }
            log.info("Updating participant {} status from {} to JOINED", user.getUsername(), participant.getStatus());
            participant.setStatus(GroupCallParticipant.ParticipantStatus.JOINED);
            participant.setJoinedAt(Instant.now());
            participant.setLeftAt(null);
        } else {
            // New participant joining mid-call
            log.info("Creating new participant record for user {}", user.getUsername());
            participant = GroupCallParticipant.builder()
                    .groupCall(groupCall)
                    .user(user)
                    .status(GroupCallParticipant.ParticipantStatus.JOINED)
                    .joinedAt(Instant.now())
                    .build();
        }
        participantRepository.save(participant);

        // If this is the first person joining after the starter, mark call as ACTIVE
        if (groupCall.getStatus() == GroupCall.GroupCallStatus.RINGING) {
            long activeCount = participantRepository.countActiveParticipants(callId);
            if (activeCount >= 2) {
                groupCall.setStatus(GroupCall.GroupCallStatus.ACTIVE);
                groupCall.setActiveAt(Instant.now());
                groupCallRepository.save(groupCall);
                clearGroupCallTimeout(callId);

                // Notify all participants that call is now active
                notifyAllParticipants(groupCall, GroupCallEventDTO.callActive(groupCall));
            }
        }

        // Generate LiveKit token
        String token = liveKitService.generateCallToken(
                groupCall.getLivekitRoomName(), user,
                groupCall.getType() == GroupCall.CallType.VIDEO ? Call.CallType.VIDEO : Call.CallType.AUDIO,
                groupCall.getType() == GroupCall.CallType.VIDEO, true);

        // Notify other participants about new joiner
        notifyOtherParticipants(groupCall, user.getId(), GroupCallEventDTO.participantJoined(groupCall, user));

        log.info("User {} joined group call {}", user.getUsername(), callId);

        return GroupCallDTO.fromEntity(groupCall, token, liveKitService.getWsUrl());
    }

    /**
     * Decline an incoming group call
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void declineGroupCall(String keycloakId, Long callId) {
        User user = userService.findByKeycloakId(keycloakId);
        groupCallRepository.findByIdForUpdate(callId)
                .orElseThrow(() -> new IllegalArgumentException("Group call not found"));
        GroupCallParticipant participant = participantRepository.findByCallIdAndUserId(callId, user.getId())
                .orElseThrow(() -> new IllegalArgumentException("You are not invited to this call"));

        if (participant.getStatus() != GroupCallParticipant.ParticipantStatus.RINGING) {
            throw new IllegalStateException("Can only decline a ringing call");
        }

        participant.setStatus(GroupCallParticipant.ParticipantStatus.DECLINED);
        participantRepository.save(participant);

        log.info("User {} declined group call {}", user.getUsername(), callId);
    }

    /**
     * Leave a group call. The client disconnects from LiveKit before it calls this, so the participant_left
     * webhook may already have marked the user as LEFT: that is a successful hang-up, not an error.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void leaveGroupCall(String keycloakId, Long callId) {
        User user = userService.findByKeycloakId(keycloakId);
        GroupCall groupCall = groupCallRepository.findByIdForUpdate(callId)
                .orElseThrow(() -> new IllegalArgumentException("Group call not found"));

        GroupCallParticipant participant = participantRepository.findByCallIdAndUserId(callId, user.getId())
                .orElseThrow(() -> new IllegalStateException("You are not in this call"));

        if (participant.getStatus() == GroupCallParticipant.ParticipantStatus.LEFT) {
            log.debug("User {} already left group call {}", user.getUsername(), callId);
            return;
        }
        if (participant.getStatus() != GroupCallParticipant.ParticipantStatus.JOINED) {
            throw new IllegalStateException("You are not currently in this call");
        }

        // Mark participant as left
        participant.setStatus(GroupCallParticipant.ParticipantStatus.LEFT);
        participant.setLeftAt(Instant.now());
        participantRepository.save(participant);

        // Notify other participants
        notifyOtherParticipants(groupCall, user.getId(), GroupCallEventDTO.participantLeft(groupCall, user));

        // Check if call should end (no more active participants)
        long activeCount = participantRepository.countActiveParticipants(callId);
        if (activeCount == 0) {
            endGroupCallInternal(groupCall);
        } else if (activeCount == 1 && groupCall.getStatus() == GroupCall.GroupCallStatus.ACTIVE) {
            // Only one person left - notify them they're alone
            List<GroupCallParticipant> remaining = participantRepository.findActiveParticipants(callId);
            if (!remaining.isEmpty()) {
                sendGroupCallEvent(remaining.get(0).getUser().getKeycloakId(),
                        GroupCallEventDTO.aloneInCall(groupCall));
            }
        }

        log.info("User {} left group call {}", user.getUsername(), callId);
    }

    /**
     * End a group call (only starter or when last person leaves)
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void endGroupCall(String keycloakId, Long callId) {
        User user = userService.findByKeycloakId(keycloakId);
        GroupCall groupCall = groupCallRepository.findByIdForUpdate(callId)
                .orElseThrow(() -> new IllegalArgumentException("Group call not found"));

        // Allow only the starter or any active participant to end the call
        GroupCallParticipant participant = participantRepository.findByCallIdAndUserId(callId, user.getId())
                .orElse(null);

        if (participant == null || participant.getStatus() != GroupCallParticipant.ParticipantStatus.JOINED) {
            throw new IllegalStateException("You are not in this call");
        }

        endGroupCallInternal(groupCall);
        log.info("Group call {} ended by {}", callId, user.getUsername());
    }

    /**
     * Get active group call for a room
     */
    @Transactional(readOnly = true)
    public Optional<GroupCallDTO> getActiveCallForRoom(String keycloakId, Long roomId) {
        User user = userService.findByKeycloakId(keycloakId);

        // Validate user is in the room
        if (!roomMembershipService.isMember(roomId, user.getId())) {
            throw new IllegalStateException("You are not a member of this room");
        }

        return groupCallRepository.findActiveCallByRoomId(roomId)
                .map(GroupCallDTO::withActiveParticipants);
    }

    /**
     * Get user's active group call (for rejoin after refresh)
     */
    @Transactional(readOnly = true)
    public Optional<GroupCallDTO> getActiveCallForUser(String keycloakId) {
        User user = userService.findByKeycloakId(keycloakId);

        return participantRepository.findActiveCallForUser(user.getId())
                .map(participant -> {
                    GroupCall call = participant.getGroupCall();
                    String token = liveKitService.generateCallToken(
                            call.getLivekitRoomName(), user,
                            call.getType() == GroupCall.CallType.VIDEO ? Call.CallType.VIDEO : Call.CallType.AUDIO,
                            call.getType() == GroupCall.CallType.VIDEO, true);
                    return GroupCallDTO.fromEntity(call, token, liveKitService.getWsUrl());
                });
    }

    /**
     * Internal method to end a group call
     */
    private void endGroupCallInternal(GroupCall groupCall) {
        groupCall.setStatus(GroupCall.GroupCallStatus.ENDED);
        groupCall.setEndedAt(Instant.now());
        groupCallRepository.save(groupCall);

        // Mark all remaining participants as LEFT
        List<GroupCallParticipant> activeParticipants = participantRepository.findActiveParticipants(groupCall.getId());
        for (GroupCallParticipant p : activeParticipants) {
            p.setStatus(GroupCallParticipant.ParticipantStatus.LEFT);
            p.setLeftAt(Instant.now());
            participantRepository.save(p);
        }

        // Notify all participants (including those who left) that call ended
        notifyAllParticipants(groupCall, GroupCallEventDTO.callEnded(groupCall));

        // Create system message in the group chat
        createGroupCallSystemMessage(groupCall);

        // Clean up Redis
        removeActiveGroupCall(groupCall);
        clearGroupCallTimeout(groupCall.getId());

        log.info("Group call {} ended", groupCall.getId());
    }

    /**
     * Create a system message in the group chat for the ended call
     */
    private void createGroupCallSystemMessage(GroupCall groupCall) {
        try {
            // Get all participants who actually joined the call (not RINGING, DECLINED, or MISSED)
            List<GroupCallParticipant> joinedParticipants = participantRepository.findByCallId(groupCall.getId())
                    .stream()
                    .filter(p -> p.getJoinedAt() != null)
                    .collect(Collectors.toList());

            // Only create system message if at least one person joined
            if (joinedParticipants.isEmpty()) {
                log.debug("No participants joined group call {}, skipping system message", groupCall.getId());
                return;
            }

            // Calculate duration
            Instant startTime = groupCall.getActiveAt() != null ? groupCall.getActiveAt() : groupCall.getCreatedAt();
            Instant endTime = groupCall.getEndedAt() != null ? groupCall.getEndedAt() : Instant.now();
            long durationSeconds = Duration.between(startTime, endTime).getSeconds();

            // Build participant names list
            List<String> participantNames = joinedParticipants.stream()
                    .map(p -> p.getUser().getDisplayName() != null
                            ? p.getUser().getDisplayName()
                            : p.getUser().getUsername())
                    .collect(Collectors.toList());

            // Build structured call data for frontend
            Map<String, Object> callData = new HashMap<>();
            callData.put("groupCallId", groupCall.getId());
            callData.put("isGroupCall", true);
            callData.put("callType", groupCall.getType().name()); // VIDEO or AUDIO
            callData.put("status", "ENDED");
            callData.put("durationSeconds", durationSeconds);
            callData.put("participants", participantNames);
            callData.put("participantCount", joinedParticipants.size());
            callData.put("startedById", groupCall.getStartedBy().getId());
            callData.put("startedByName", groupCall.getStartedBy().getDisplayName() != null
                    ? groupCall.getStartedBy().getDisplayName()
                    : groupCall.getStartedBy().getUsername());

            messageService.sendCallSystemMessage(
                    groupCall.getRoom().getId(),
                    callData,
                    groupCall.getStartedBy().getId()
            );

            log.info("Created group call system message for call {} with {} participants",
                    groupCall.getId(), joinedParticipants.size());
        } catch (Exception e) {
            log.error("Failed to create group call system message for call {}: {}",
                    groupCall.getId(), e.getMessage());
        }
    }

    /**
     * Scheduled task to handle ring timeouts
     */
    @Scheduled(fixedRate = 5000) // Run every 5 seconds
    @SchedulerLock(name = "group-call-timeouts", lockAtMostFor = "PT4S")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void checkGroupCallTimeouts() {
        Set<String> timeoutKeys = com.codelabr.chatserver.util.RedisKeyScanner.scan(redisTemplate, GROUP_CALL_TIMEOUT_PREFIX + "*");
        if (timeoutKeys == null || timeoutKeys.isEmpty()) {
            return;
        }

        for (String key : timeoutKeys) {
            try {
                String timeoutStr = redisTemplate.opsForValue().get(key);
                if (timeoutStr == null) continue;

                Instant timeout = Instant.parse(timeoutStr);
                if (Instant.now().isAfter(timeout)) {
                    String callIdStr = key.substring(GROUP_CALL_TIMEOUT_PREFIX.length());
                    Long callId = Long.parseLong(callIdStr);

                    handleRingTimeout(callId);
                }
            } catch (Exception e) {
                log.error("Error handling group call timeout for {}: {}", key, e.getMessage());
            }
        }
    }

    /**
     * Handle ring timeout for a group call
     */
    private void handleRingTimeout(Long callId) {
        GroupCall groupCall = groupCallRepository.findByIdForUpdate(callId).orElse(null);
        if (groupCall == null || groupCall.getStatus() != GroupCall.GroupCallStatus.RINGING) {
            clearGroupCallTimeout(callId);
            return;
        }

        log.info("Group call {} ring timeout", callId);

        // Mark all RINGING participants as MISSED
        participantRepository.updateRingingToMissed(callId);

        // Check how many are actually in the call
        long activeCount = participantRepository.countActiveParticipants(callId);

        if (activeCount == 0) {
            // No one joined - end the call
            endGroupCallInternal(groupCall);
        } else if (activeCount == 1) {
            // Only the starter is in the call - notify them they're alone
            groupCall.setStatus(GroupCall.GroupCallStatus.ACTIVE);
            groupCall.setActiveAt(Instant.now());
            groupCallRepository.save(groupCall);

            List<GroupCallParticipant> remaining = participantRepository.findActiveParticipants(callId);
            if (!remaining.isEmpty()) {
                sendGroupCallEvent(remaining.get(0).getUser().getKeycloakId(),
                        GroupCallEventDTO.aloneAfterTimeout(groupCall));
            }
        } else {
            // Multiple people in call - transition to ACTIVE
            groupCall.setStatus(GroupCall.GroupCallStatus.ACTIVE);
            groupCall.setActiveAt(Instant.now());
            groupCallRepository.save(groupCall);

            notifyAllParticipants(groupCall, GroupCallEventDTO.callActive(groupCall));
        }

        clearGroupCallTimeout(callId);
    }

    /**
     * Request a participant to mute (soft mute - they can unmute themselves)
     * Only admins, moderators, and room creators can request mute
     */
    @Transactional
    public void requestMuteParticipant(String keycloakId, Long callId, Long targetUserId) {
        User requester = userService.findByKeycloakId(keycloakId);
        GroupCall groupCall = groupCallRepository.findById(callId)
                .orElseThrow(() -> new IllegalArgumentException("Group call not found"));

        // Validate call is active
        if (groupCall.getStatus() == GroupCall.GroupCallStatus.ENDED) {
            throw new IllegalStateException("This call has ended");
        }

        // Get room to check permissions
        Room room = groupCall.getRoom();

        // Check if requester has permission (admin, moderator, or room creator)
        boolean isAdmin = requester.getRoles().contains(User.UserRole.KONNEK_ADMIN);
        boolean isModerator = requester.getRoles().contains(User.UserRole.KONNEK_MODERATOR);
        boolean isRoomCreator = room.getCreatedBy().getId().equals(requester.getId());

        if (!isAdmin && !isModerator && !isRoomCreator) {
            throw new IllegalStateException("You don't have permission to mute participants");
        }

        // Cannot mute yourself
        if (requester.getId().equals(targetUserId)) {
            throw new IllegalStateException("You cannot mute yourself");
        }

        // Check if target is in the call
        User targetUser = userRepository.findById(targetUserId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));

        GroupCallParticipant targetParticipant = participantRepository.findByCallIdAndUserId(callId, targetUserId)
                .orElseThrow(() -> new IllegalArgumentException("User is not in this call"));

        if (targetParticipant.getStatus() != GroupCallParticipant.ParticipantStatus.JOINED) {
            throw new IllegalStateException("User is not currently in this call");
        }

        // Send mute request to target user
        sendGroupCallEvent(targetUser.getKeycloakId(), GroupCallEventDTO.muteRequest(groupCall, requester));

        log.info("User {} requested mute for user {} in group call {}",
                requester.getUsername(), targetUser.getUsername(), callId);
    }

    /**
     * Invite a non-call user to join an in-progress group call.
     *
     * Validations:
     *   - Call must exist and not be ENDED
     *   - Requester must be a JOINED participant of the call
     *   - Target user must be a member of the room
     *   - Target user must NOT currently be a JOINED participant
     *
     * Server-side dedup: Redis key with 30s TTL. Returns 409 Conflict if a
     * recent invitation is already pending for the same target.
     */
    @Transactional
    public void inviteToCall(String requesterKeycloakId, Long callId, Long targetUserId) {
        User requester = userService.findByKeycloakId(requesterKeycloakId);
        GroupCall groupCall = groupCallRepository.findById(callId)
                .orElseThrow(() -> new IllegalArgumentException("Group call not found"));

        // 1. Call not ended
        if (groupCall.getStatus() == GroupCall.GroupCallStatus.ENDED) {
            throw new IllegalStateException("This call has ended");
        }

        // 2. Requester must be a JOINED participant of this call
        GroupCallParticipant requesterParticipant = participantRepository
                .findByCallIdAndUserId(callId, requester.getId())
                .orElseThrow(() -> new IllegalStateException("You are not in this call"));
        if (requesterParticipant.getStatus() != GroupCallParticipant.ParticipantStatus.JOINED) {
            throw new IllegalStateException("You must be in the call to invite others");
        }

        // 3. Target user exists
        User targetUser = userRepository.findById(targetUserId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));

        // 4. Target must be a member of the room
        Room room = groupCall.getRoom();
        if (!roomMembershipService.isMember(room.getId(), targetUserId)) {
            throw new IllegalStateException("User is not a member of this room");
        }

        // 5. Target must NOT already be in the call (JOINED status)
        boolean alreadyInCall = participantRepository.findByCallIdAndUserId(callId, targetUserId)
                .map(p -> p.getStatus() == GroupCallParticipant.ParticipantStatus.JOINED)
                .orElse(false);
        if (alreadyInCall) {
            throw new IllegalStateException("User is already in the call");
        }

        // 6. Server-side dedup: 30s TTL Redis key per (callId, userId)
        String dedupKey = GROUP_CALL_INVITATION_PREFIX + callId + ":" + targetUserId;
        Boolean wasSet = redisTemplate.opsForValue()
                .setIfAbsent(dedupKey, requester.getKeycloakId(), Duration.ofSeconds(GROUP_CALL_INVITATION_TTL_SECONDS));
        if (Boolean.FALSE.equals(wasSet)) {
            throw new ConflictException("An invitation is already pending for this user");
        }

        // 7. Build the invitation payload + deliver to the invitee's personal STOMP queue
        Instant expiresAt = Instant.now().plusSeconds(GROUP_CALL_INVITATION_TTL_SECONDS);
        Map<String, Object> payload = new HashMap<>();
        payload.put("callId", groupCall.getId());
        payload.put("roomId", room.getId());
        payload.put("callType", groupCall.getType().name());
        payload.put("invitedBy", UserDTO.fromEntity(requester));
        payload.put("expiresAt", expiresAt.toString());

        messagingTemplate.convertAndSendToUser(
                targetUser.getKeycloakId(), "/queue/group-call-invitations", payload);

        log.info("User {} invited user {} to group call {}",
                requester.getUsername(), targetUser.getUsername(), callId);
    }

    // ============ Redis helpers ============

    private void registerActiveGroupCall(GroupCall call) {
        String key = GROUP_CALL_ACTIVE_PREFIX + call.getRoom().getId();
        redisTemplate.opsForValue().set(key, String.valueOf(call.getId()), Duration.ofHours(24));
    }

    private void removeActiveGroupCall(GroupCall call) {
        redisTemplate.delete(GROUP_CALL_ACTIVE_PREFIX + call.getRoom().getId());
    }

    private void setGroupCallTimeout(Long callId, int timeoutSeconds) {
        String key = GROUP_CALL_TIMEOUT_PREFIX + callId;
        Instant timeoutAt = Instant.now().plusSeconds(timeoutSeconds);
        redisTemplate.opsForValue().set(key, timeoutAt.toString(), Duration.ofSeconds(timeoutSeconds + 10));
    }

    private void clearGroupCallTimeout(Long callId) {
        redisTemplate.delete(GROUP_CALL_TIMEOUT_PREFIX + callId);
    }

    // ============ WebSocket notification helpers ============

    /** Sent after commit, so clients never get an event of a request that was rolled back. */
    private void sendGroupCallEvent(String keycloakId, GroupCallEventDTO event) {
        WebSocketMessage wsMessage = WebSocketMessage.builder()
                .type(WebSocketMessage.MessageType.GROUP_CALL_EVENT)
                .timestamp(Instant.now())
                .data(event)
                .build();
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                messagingTemplate.convertAndSendToUser(keycloakId, "/queue/group-calls", wsMessage);
            }
        });
    }

    private void notifyAllParticipants(GroupCall groupCall, GroupCallEventDTO event) {
        List<GroupCallParticipant> allParticipants = participantRepository.findByCallId(groupCall.getId());
        for (GroupCallParticipant p : allParticipants) {
            sendGroupCallEvent(p.getUser().getKeycloakId(), event);
        }
    }

    private void notifyOtherParticipants(GroupCall groupCall, Long excludeUserId, GroupCallEventDTO event) {
        List<GroupCallParticipant> activeParticipants = participantRepository.findActiveParticipants(groupCall.getId());
        for (GroupCallParticipant p : activeParticipants) {
            if (!p.getUser().getId().equals(excludeUserId)) {
                sendGroupCallEvent(p.getUser().getKeycloakId(), event);
            }
        }
    }
}
