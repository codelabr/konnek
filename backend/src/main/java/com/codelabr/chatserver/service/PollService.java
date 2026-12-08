package com.codelabr.chatserver.service;

import com.codelabr.chatserver.exception.AccessDeniedException;
import com.codelabr.chatserver.domain.*;
import com.codelabr.chatserver.dto.*;
import com.codelabr.chatserver.repository.*;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;
import org.springframework.transaction.annotation.Transactional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.hibernate.Hibernate;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class PollService {

    private final PollRepository pollRepository;
    private final PollVoteRepository pollVoteRepository;
    private final RoomRepository roomRepository;
    private final RoomMembershipService roomMembershipService;
    private final MessageRepository messageRepository;
    private final UserService userService;
    private final SimpMessagingTemplate messagingTemplate;

    // Helper method to initialize votes for all options (needed due to LAZY loading)
    private void initializeVotes(Poll poll) {
        for (PollOption option : poll.getOptions()) {
            Hibernate.initialize(option.getVotes());
        }
    }

    @Transactional
    public PollDTO createPoll(String keycloakId, CreatePollRequest request) {
        User creator = userService.findByKeycloakId(keycloakId);
        Room room = roomRepository.findById(request.getRoomId())
                .orElseThrow(() -> new RuntimeException("Room not found"));

        // Verify room type - polls only allowed in GROUP and CHANNEL
        if (room.getType() == Room.RoomType.DIRECT) {
            throw new RuntimeException("Polls are not allowed in direct messages");
        }

        // Verify user is a participant
        if (!room.getParticipants().contains(creator)) {
            throw new RuntimeException("User is not a participant of this room");
        }

        // Create poll
        Poll poll = Poll.builder()
                .room(room)
                .creator(creator)
                .question(request.getQuestion())
                .isAnonymous(request.getIsAnonymous() != null ? request.getIsAnonymous() : false)
                .expiresAt(request.getExpiresAt())
                .build();

        // Add options
        for (int i = 0; i < request.getOptions().size(); i++) {
            PollOption option = PollOption.builder()
                    .text(request.getOptions().get(i))
                    .displayOrder(i)
                    .build();
            poll.addOption(option);
        }

        poll = pollRepository.save(poll);

        // Create a message for the poll
        Map<String, Object> content = new HashMap<>();
        content.put("pollId", poll.getId());
        content.put("question", poll.getQuestion());

        Message message = Message.builder()
                .room(room)
                .sender(creator)
                .type(Message.MessageType.POLL)
                .content(content)
                .timestamp(Instant.now())
                .build();

        message = messageRepository.save(message);
        poll.setMessage(message);
        poll = pollRepository.save(poll);

        PollDTO pollDTO = PollDTO.fromEntity(poll, creator.getId());

        // Broadcast new poll to room
        broadcastPollEvent(room.getId(), "POLL_CREATED", pollDTO);

        // Also broadcast message
        MessageDTO messageDTO = MessageDTO.fromEntity(message);
        messageDTO.getContent().put("poll", pollDTO);
        broadcastMessage(room.getId(), messageDTO);

        return pollDTO;
    }

    @Transactional
    public PollDTO vote(String keycloakId, Long pollId, Long optionId) {
        User user = userService.findByKeycloakId(keycloakId);
        Poll poll = pollRepository.findByIdWithOptions(pollId)
                .orElseThrow(() -> new RuntimeException("Poll not found"));

        // Verify poll is active
        if (!poll.isActive()) {
            throw new RuntimeException("Poll is no longer active");
        }

        // Verify user is a participant
        if (!poll.getRoom().getParticipants().contains(user)) {
            throw new RuntimeException("User is not a participant of this room");
        }

        // Find the option
        PollOption selectedOption = poll.getOptions().stream()
                .filter(opt -> opt.getId().equals(optionId))
                .findFirst()
                .orElseThrow(() -> new RuntimeException("Option not found"));

        // Check for existing vote and delete it first
        var existingVoteOpt = pollVoteRepository.findByPollIdAndUserId(pollId, user.getId());
        if (existingVoteOpt.isPresent()) {
            PollVote existingVote = existingVoteOpt.get();
            existingVote.getOption().getVotes().remove(existingVote);
            pollVoteRepository.delete(existingVote);
            pollVoteRepository.flush(); // Ensure delete is committed before insert
        }

        // Create new vote
        PollVote vote = PollVote.builder()
                .poll(poll)
                .option(selectedOption)
                .user(user)
                .votedAt(Instant.now())
                .build();

        selectedOption.addVote(vote);
        pollVoteRepository.save(vote);

        // Refresh poll data
        poll = pollRepository.findByIdWithOptions(pollId).get();
        PollDTO pollDTO = PollDTO.fromEntity(poll, user.getId());

        // Broadcast vote update
        broadcastPollEvent(poll.getRoom().getId(), "POLL_VOTED", pollDTO);

        return pollDTO;
    }

    @Transactional
    public PollDTO updatePoll(String keycloakId, Long pollId, UpdatePollRequest request) {
        User user = userService.findByKeycloakId(keycloakId);
        Poll poll = pollRepository.findByIdWithOptions(pollId)
                .orElseThrow(() -> new RuntimeException("Poll not found"));

        // Verify creator
        if (!poll.getCreator().getId().equals(user.getId())) {
            throw new RuntimeException("Only the creator can edit the poll");
        }

        // Check if poll has votes - limit what can be changed
        boolean hasVotes = poll.getTotalVotes() > 0;

        if (request.getQuestion() != null) {
            poll.setQuestion(request.getQuestion());
        }

        if (request.getIsAnonymous() != null && !hasVotes) {
            poll.setIsAnonymous(request.getIsAnonymous());
        }

        if (request.getExpiresAt() != null) {
            poll.setExpiresAt(request.getExpiresAt());
        }

        // Only allow changing options if no votes yet
        if (request.getOptions() != null && !hasVotes) {
            poll.getOptions().clear();
            for (int i = 0; i < request.getOptions().size(); i++) {
                PollOption option = PollOption.builder()
                        .text(request.getOptions().get(i))
                        .displayOrder(i)
                        .build();
                poll.addOption(option);
            }
        }

        poll = pollRepository.save(poll);
        PollDTO pollDTO = PollDTO.fromEntity(poll, user.getId());

        // Broadcast update
        broadcastPollEvent(poll.getRoom().getId(), "POLL_UPDATED", pollDTO);

        return pollDTO;
    }

    @Transactional
    public PollDTO closePoll(String keycloakId, Long pollId) {
        User user = userService.findByKeycloakId(keycloakId);
        Poll poll = pollRepository.findByIdWithOptions(pollId)
                .orElseThrow(() -> new RuntimeException("Poll not found"));

        // Verify creator
        if (!poll.getCreator().getId().equals(user.getId())) {
            throw new RuntimeException("Only the creator can close the poll");
        }

        poll.setClosedAt(Instant.now());
        poll = pollRepository.save(poll);

        PollDTO pollDTO = PollDTO.fromEntity(poll, user.getId());

        // Broadcast close event
        broadcastPollEvent(poll.getRoom().getId(), "POLL_CLOSED", pollDTO);

        return pollDTO;
    }

    @Transactional
    public PollDTO reopenPoll(String keycloakId, Long pollId) {
        User user = userService.findByKeycloakId(keycloakId);
        Poll poll = pollRepository.findByIdWithOptions(pollId)
                .orElseThrow(() -> new RuntimeException("Poll not found"));

        // Verify creator
        if (!poll.getCreator().getId().equals(user.getId())) {
            throw new RuntimeException("Only the creator can reopen the poll");
        }

        // Verify poll is closed
        if (poll.getClosedAt() == null) {
            throw new RuntimeException("Poll is not closed");
        }

        // Verify poll is not expired (if it has an expiration)
        if (poll.getExpiresAt() != null && poll.getExpiresAt().isBefore(Instant.now())) {
            throw new RuntimeException("Cannot reopen an expired poll");
        }

        poll.setClosedAt(null);
        poll = pollRepository.save(poll);

        PollDTO pollDTO = PollDTO.fromEntity(poll, user.getId());

        // Broadcast reopen event
        broadcastPollEvent(poll.getRoom().getId(), "POLL_REOPENED", pollDTO);

        return pollDTO;
    }

    @Transactional
    public void deletePoll(String keycloakId, Long pollId) {
        User user = userService.findByKeycloakId(keycloakId);
        Poll poll = pollRepository.findById(pollId)
                .orElseThrow(() -> new RuntimeException("Poll not found"));

        // Verify creator
        if (!poll.getCreator().getId().equals(user.getId())) {
            throw new RuntimeException("Only the creator can delete the poll");
        }

        Long roomId = poll.getRoom().getId();
        Long messageId = poll.getMessage() != null ? poll.getMessage().getId() : null;

        poll.setIsDeleted(true);
        pollRepository.save(poll);

        // Also mark the message as deleted
        if (poll.getMessage() != null) {
            poll.getMessage().setIsDeleted(true);
            messageRepository.save(poll.getMessage());
        }

        // Broadcast delete event
        Map<String, Object> deleteData = new HashMap<>();
        deleteData.put("pollId", pollId);
        deleteData.put("messageId", messageId);

        WebSocketMessage wsMessage = WebSocketMessage.builder()
                .type(WebSocketMessage.MessageType.POLL_DELETED)
                .timestamp(Instant.now())
                .data(deleteData)
                .build();

        messagingTemplate.convertAndSend("/topic/room." + roomId, wsMessage);
    }

    @Transactional
    public PollDTO getPoll(String keycloakId, Long pollId) {
        User user = userService.findByKeycloakId(keycloakId);
        Poll poll = pollRepository.findByIdWithOptions(pollId)
                .orElseThrow(() -> new RuntimeException("Poll not found"));
        if (!roomMembershipService.isMember(poll.getRoom().getId(), user.getId())) {
            throw new AccessDeniedException("NOT_ROOM_MEMBER", "You are not a member of this room");
        }

        initializeVotes(poll);
        return PollDTO.fromEntity(poll, user.getId());
    }

    @Transactional
    public PollDTO getPollByMessageId(String keycloakId, Long messageId) {
        User user = userService.findByKeycloakId(keycloakId);
        Poll poll = pollRepository.findByMessageIdWithOptions(messageId)
                .orElseThrow(() -> new RuntimeException("Poll not found"));
        if (!roomMembershipService.isMember(poll.getRoom().getId(), user.getId())) {
            throw new AccessDeniedException("NOT_ROOM_MEMBER", "You are not a member of this room");
        }

        initializeVotes(poll);
        return PollDTO.fromEntity(poll, user.getId());
    }

    private void broadcastPollEvent(Long roomId, String eventType, PollDTO pollDTO) {
        WebSocketMessage.MessageType type = switch (eventType) {
            case "POLL_CREATED" -> WebSocketMessage.MessageType.POLL_CREATED;
            case "POLL_VOTED" -> WebSocketMessage.MessageType.POLL_VOTED;
            case "POLL_UPDATED" -> WebSocketMessage.MessageType.POLL_UPDATED;
            case "POLL_CLOSED" -> WebSocketMessage.MessageType.POLL_CLOSED;
            case "POLL_REOPENED" -> WebSocketMessage.MessageType.POLL_REOPENED;
            default -> throw new IllegalArgumentException("Unknown event type: " + eventType);
        };

        // Broadcast to WEB clients via STOMP
        WebSocketMessage wsMessage = WebSocketMessage.builder()
                .type(type)
                .timestamp(Instant.now())
                .data(pollDTO)
                .build();

        messagingTemplate.convertAndSend("/topic/room." + roomId, wsMessage);
    }

    private void broadcastMessage(Long roomId, MessageDTO messageDTO) {
        // Broadcast to WEB clients via STOMP
        WebSocketMessage wsMessage = WebSocketMessage.builder()
                .type(WebSocketMessage.MessageType.MESSAGE_NEW)
                .timestamp(Instant.now())
                .data(messageDTO)
                .build();

        messagingTemplate.convertAndSend("/topic/room." + roomId, wsMessage);
    }
}
