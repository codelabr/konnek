package com.codelabr.chatserver.service;

import com.codelabr.chatserver.repository.RoomRepository;
import com.codelabr.chatserver.exception.AccessDeniedException;
import com.codelabr.chatserver.exception.ResourceNotFoundException;
import com.codelabr.chatserver.domain.Message;
import com.codelabr.chatserver.domain.Reaction;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.dto.ReactionDTO;
import com.codelabr.chatserver.dto.UserDTO;
import com.codelabr.chatserver.repository.MessageRepository;
import com.codelabr.chatserver.repository.ReactionRepository;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;
import org.springframework.transaction.annotation.Transactional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class ReactionService {

    private final ReactionRepository reactionRepository;
    private final MessageRepository messageRepository;
    private final RoomMembershipService roomMembershipService;
    private final UserService userService;
    private final SimpMessagingTemplate messagingTemplate;

    /**
     * Add or toggle a reaction. Each user can only have one reaction per message.
     * - If user has no reaction: add the new reaction
     * - If user has same emoji: remove it (toggle off)
     * - If user has different emoji: replace it with the new one
     *
     * @return ReactionResult indicating what action was taken
     */
    @Transactional
    public ReactionResult addReaction(String keycloakId, Long messageId, String emoji) {
        User user = userService.findByKeycloakId(keycloakId);
        Message message = messageRepository.findById(messageId)
                .orElseThrow(() -> new ResourceNotFoundException("Message", messageId));

        if (!roomMembershipService.isMember(message.getRoom().getId(), user.getId())) {
            throw new AccessDeniedException("NOT_ROOM_MEMBER", "You are not a member of this room");
        }

        // Find user's existing reaction on this message (if any)
        Optional<Reaction> existingReaction = reactionRepository.findByMessageIdAndUserId(
                messageId, user.getId()
        );

        ReactionResult.Action action;
        String previousEmoji = null;
        List<ReactionDTO> allReactions;

        if (existingReaction.isPresent()) {
            Reaction existing = existingReaction.get();
            previousEmoji = existing.getEmoji();

            if (existing.getEmoji().equals(emoji)) {
                // Same emoji - toggle off (remove)
                Long deletedReactionId = existing.getId();

                // Get all reactions BEFORE delete
                List<Reaction> allReactionsBefore = reactionRepository.findByMessageId(messageId);

                // Delete using direct JPQL DELETE
                reactionRepository.deleteReactionById(deletedReactionId);

                // Manually filter out the deleted reaction
                allReactions = allReactionsBefore.stream()
                        .filter(r -> !r.getId().equals(deletedReactionId))
                        .collect(Collectors.groupingBy(Reaction::getEmoji))
                        .entrySet().stream()
                        .map(entry -> {
                            String emojiKey = entry.getKey();
                            List<Reaction> reactionsForEmoji = entry.getValue();
                            List<UserDTO> users = reactionsForEmoji.stream()
                                    .map(r -> UserDTO.fromEntity(r.getUser()))
                                    .collect(Collectors.toList());
                            return ReactionDTO.builder()
                                    .emoji(emojiKey)
                                    .users(users)
                                    .count(users.size())
                                    .build();
                        })
                        .collect(Collectors.toList());

                action = ReactionResult.Action.REMOVED;
            } else {
                // Different emoji - replace
                existing.setEmoji(emoji);
                reactionRepository.saveAndFlush(existing);
                action = ReactionResult.Action.REPLACED;
                allReactions = getReactionsForMessage(messageId);
            }
        } else {
            // No existing reaction - create new
            Reaction reaction = Reaction.builder()
                    .message(message)
                    .user(user)
                    .emoji(emoji)
                    .build();
            reactionRepository.saveAndFlush(reaction);
            action = ReactionResult.Action.ADDED;
            allReactions = getReactionsForMessage(messageId);
        }

        // Broadcast to all clients
        broadcastReactions(message.getRoom().getId(), messageId, allReactions);

        return ReactionResult.builder()
                .action(action)
                .emoji(emoji)
                .previousEmoji(previousEmoji)
                .user(UserDTO.fromEntity(user))
                .allReactions(allReactions)
                .build();
    }

    /**
     * Remove the user's reaction from a message (if exists)
     *
     * @return true if a reaction was found and deleted, false otherwise
     */
    @Transactional
    public boolean removeReaction(String keycloakId, Long messageId) {
        User user = userService.findByKeycloakId(keycloakId);
        log.info("removeReaction called: keycloakId={}, messageId={}, resolvedUserId={}",
                keycloakId, messageId, user.getId());

        Message message = messageRepository.findById(messageId)
                .orElseThrow(() -> new ResourceNotFoundException("Message", messageId));

        if (!roomMembershipService.isMember(message.getRoom().getId(), user.getId())) {
            throw new AccessDeniedException("NOT_ROOM_MEMBER", "You are not a member of this room");
        }

        Optional<Reaction> reactionToDelete = reactionRepository.findByMessageIdAndUserId(
                messageId, user.getId()
        );

        if (reactionToDelete.isPresent()) {
            Long deletedReactionId = reactionToDelete.get().getId();
            String deletedEmoji = reactionToDelete.get().getEmoji();
            log.info("Removing reaction: id={}, emoji={}, messageId={}, userId={}",
                    deletedReactionId, deletedEmoji, messageId, user.getId());

            // Get all reactions BEFORE delete
            List<Reaction> allReactionsBefore = reactionRepository.findByMessageId(messageId);
            log.info("Reactions before delete: {}", allReactionsBefore.stream()
                    .map(r -> r.getId() + ":" + r.getEmoji())
                    .collect(Collectors.toList()));

            // Delete the reaction using direct JPQL DELETE
            reactionRepository.deleteReactionById(deletedReactionId);
            log.info("Reaction deleted with JPQL DELETE");

            // Manually filter out the deleted reaction and convert to DTO
            List<ReactionDTO> remainingReactions = allReactionsBefore.stream()
                    .filter(r -> !r.getId().equals(deletedReactionId))
                    .collect(Collectors.groupingBy(Reaction::getEmoji))
                    .entrySet().stream()
                    .map(entry -> {
                        String emojiKey = entry.getKey();
                        List<Reaction> reactionsForEmoji = entry.getValue();
                        List<UserDTO> users = reactionsForEmoji.stream()
                                .map(r -> UserDTO.fromEntity(r.getUser()))
                                .collect(Collectors.toList());
                        return ReactionDTO.builder()
                                .emoji(emojiKey)
                                .users(users)
                                .count(users.size())
                                .build();
                    })
                    .collect(Collectors.toList());

            log.info("Remaining reactions after filter: {}", remainingReactions);
            broadcastReactions(message.getRoom().getId(), messageId, remainingReactions);
            return true;
        } else {
            log.warn("No reaction found to delete for messageId={}, userId={}", messageId, user.getId());
            return false;
        }
    }

    private List<ReactionDTO> getReactionsForMessage(Long messageId) {
        List<Reaction> reactions = reactionRepository.findByMessageId(messageId);
        return convertReactionsToDTO(reactions);
    }

    private List<ReactionDTO> convertReactionsToDTO(List<Reaction> reactions) {
        return reactions.stream()
                .collect(Collectors.groupingBy(Reaction::getEmoji))
                .entrySet().stream()
                .map(entry -> {
                    String emojiKey = entry.getKey();
                    List<Reaction> reactionsForEmoji = entry.getValue();
                    List<UserDTO> users = reactionsForEmoji.stream()
                            .map(r -> UserDTO.fromEntity(r.getUser()))
                            .collect(Collectors.toList());
                    return ReactionDTO.builder()
                            .emoji(emojiKey)
                            .users(users)
                            .count(users.size())
                            .build();
                })
                .collect(Collectors.toList());
    }

    private void broadcastReactions(Long roomId, Long messageId, List<ReactionDTO> reactions) {
        log.info("Broadcasting reactions for messageId={}, roomId={}, reactions={}",
                messageId, roomId, reactions);

        // Broadcast to web clients via STOMP
        ReactionUpdateEvent event = new ReactionUpdateEvent(messageId, reactions);
        WebSocketMessage wsMessage = WebSocketMessage.builder()
                .type(WebSocketMessage.MessageType.REACTION_UPDATED)
                .timestamp(Instant.now())
                .data(event)
                .build();

        messagingTemplate.convertAndSend("/topic/room." + roomId, wsMessage);

        log.info("Broadcast complete for messageId={}", messageId);
    }

    // Event payload for WebSocket broadcast
    record ReactionUpdateEvent(Long messageId, List<ReactionDTO> reactions) {}

    // Result object for reaction operations
    @lombok.Builder
    @lombok.Data
    public static class ReactionResult {
        public enum Action { ADDED, REMOVED, REPLACED }

        private Action action;
        private String emoji;
        private String previousEmoji;
        private UserDTO user;
        private List<ReactionDTO> allReactions;
    }
}
