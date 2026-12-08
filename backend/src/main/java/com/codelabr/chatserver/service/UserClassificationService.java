package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.domain.UserClassification;
import com.codelabr.chatserver.dto.CreateClassificationRequest;
import com.codelabr.chatserver.dto.UpdateClassificationRequest;
import com.codelabr.chatserver.dto.UserClassificationDTO;
import com.codelabr.chatserver.repository.UserClassificationRepository;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;
import org.springframework.transaction.annotation.Transactional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Lazy;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class UserClassificationService {

    private final UserClassificationRepository classificationRepository;
    private final UserService userService;

    // Use setter injection with @Lazy to break potential circular dependency
    private SimpMessagingTemplate messagingTemplate;

    @Lazy
    @org.springframework.beans.factory.annotation.Autowired
    public void setMessagingTemplate(SimpMessagingTemplate messagingTemplate) {
        this.messagingTemplate = messagingTemplate;
    }

    /**
     * Get all classifications for the current user
     */
    @Transactional
    public List<UserClassificationDTO> getClassifications(String keycloakId) {
        User user = userService.findByKeycloakId(keycloakId);
        return classificationRepository.findByUserIdOrderBySortOrder(user.getId()).stream()
                .map(UserClassificationDTO::fromEntity)
                .collect(Collectors.toList());
    }

    /**
     * Get a specific classification by ID
     */
    @Transactional
    public UserClassificationDTO getClassification(String keycloakId, Long id) {
        User user = userService.findByKeycloakId(keycloakId);
        UserClassification classification = classificationRepository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new RuntimeException("Classification not found"));
        return UserClassificationDTO.fromEntity(classification);
    }

    /**
     * Create a new classification
     */
    @Transactional
    public UserClassificationDTO createClassification(String keycloakId, CreateClassificationRequest request) {
        User user = userService.findByKeycloakId(keycloakId);

        // Check for duplicate name
        if (classificationRepository.existsByUserIdAndNameIgnoreCase(user.getId(), request.getName())) {
            throw new RuntimeException("Classification with this name already exists");
        }

        // Get the next sort order
        Integer maxSortOrder = classificationRepository.findMaxSortOrderByUserId(user.getId());
        int nextSortOrder = maxSortOrder + 1;

        UserClassification classification = UserClassification.builder()
                .user(user)
                .name(request.getName().trim())
                .color(request.getColor() != null ? request.getColor() : "#6366F1")
                .sortOrder(nextSortOrder)
                .build();

        UserClassification saved = classificationRepository.save(classification);
        log.info("Classification created: {} by user {}", saved.getName(), user.getUsername());

        // Broadcast to user's connected devices
        broadcastClassificationChange(keycloakId, "CLASSIFICATION_CREATED", UserClassificationDTO.fromEntity(saved));

        return UserClassificationDTO.fromEntity(saved);
    }

    /**
     * Update an existing classification
     */
    @Transactional
    public UserClassificationDTO updateClassification(String keycloakId, Long id, UpdateClassificationRequest request) {
        User user = userService.findByKeycloakId(keycloakId);
        UserClassification classification = classificationRepository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new RuntimeException("Classification not found"));

        // Check for duplicate name (excluding current)
        if (request.getName() != null &&
            classificationRepository.existsByUserIdAndNameIgnoreCaseExcludingId(user.getId(), request.getName(), id)) {
            throw new RuntimeException("Classification with this name already exists");
        }

        if (request.getName() != null) {
            classification.setName(request.getName().trim());
        }
        if (request.getColor() != null) {
            classification.setColor(request.getColor());
        }
        if (request.getSortOrder() != null) {
            classification.setSortOrder(request.getSortOrder());
        }

        UserClassification saved = classificationRepository.save(classification);
        log.info("Classification updated: {} by user {}", saved.getName(), user.getUsername());

        // Broadcast to user's connected devices
        broadcastClassificationChange(keycloakId, "CLASSIFICATION_UPDATED", UserClassificationDTO.fromEntity(saved));

        return UserClassificationDTO.fromEntity(saved);
    }

    /**
     * Delete a classification
     */
    @Transactional
    public void deleteClassification(String keycloakId, Long id) {
        User user = userService.findByKeycloakId(keycloakId);
        UserClassification classification = classificationRepository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new RuntimeException("Classification not found"));

        // Clear references in UserRoomSettings before deletion
        classificationRepository.clearClassificationReferences(id);

        classificationRepository.delete(classification);
        log.info("Classification deleted: {} by user {}", classification.getName(), user.getUsername());

        // Broadcast to user's connected devices
        Map<String, Object> data = new HashMap<>();
        data.put("id", id);
        broadcastClassificationChange(keycloakId, "CLASSIFICATION_DELETED", data);
    }

    /**
     * Reorder classifications
     */
    @Transactional
    public List<UserClassificationDTO> reorderClassifications(String keycloakId, List<Long> orderedIds) {
        User user = userService.findByKeycloakId(keycloakId);

        // Verify all IDs belong to the user
        List<UserClassification> classifications = classificationRepository.findByUserIdOrderBySortOrder(user.getId());
        Map<Long, UserClassification> classificationMap = classifications.stream()
                .collect(Collectors.toMap(UserClassification::getId, c -> c));

        if (orderedIds.size() != classifications.size()) {
            throw new RuntimeException("Invalid reorder request - must include all classifications");
        }

        for (Long id : orderedIds) {
            if (!classificationMap.containsKey(id)) {
                throw new RuntimeException("Invalid classification ID: " + id);
            }
        }

        // Update sort orders
        for (int i = 0; i < orderedIds.size(); i++) {
            UserClassification classification = classificationMap.get(orderedIds.get(i));
            classification.setSortOrder(i);
            classificationRepository.save(classification);
        }

        log.info("Classifications reordered by user {}", user.getUsername());

        // Return updated list
        List<UserClassificationDTO> result = getClassifications(keycloakId);

        // Broadcast to user's connected devices
        broadcastClassificationChange(keycloakId, "CLASSIFICATIONS_REORDERED", result);

        return result;
    }

    /**
     * Broadcast classification change to user's connected devices
     */
    private void broadcastClassificationChange(String keycloakId, String action, Object data) {
        Map<String, Object> payload = new HashMap<>();
        payload.put("action", action);
        payload.put("classification", data);

        WebSocketMessage message = WebSocketMessage.builder()
                .type(WebSocketMessage.MessageType.CLASSIFICATION_UPDATED)
                .timestamp(Instant.now())
                .data(payload)
                .build();

        messagingTemplate.convertAndSendToUser(
                keycloakId,
                "/queue/notifications",
                message
        );

        log.debug("Broadcast classification change to user {}: {}", keycloakId, action);
    }
}
