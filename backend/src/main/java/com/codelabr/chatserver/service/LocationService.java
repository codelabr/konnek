package com.codelabr.chatserver.service;

import com.codelabr.chatserver.exception.AccessDeniedException;
import com.codelabr.chatserver.domain.*;
import com.codelabr.chatserver.dto.LocationDTO;
import com.codelabr.chatserver.dto.LocationPointDTO;
import com.codelabr.chatserver.dto.MessageDTO;
import com.codelabr.chatserver.repository.LocationPointRepository;
import com.codelabr.chatserver.repository.LocationRepository;
import com.codelabr.chatserver.repository.MessageRepository;
import com.codelabr.chatserver.repository.RoomRepository;
import com.codelabr.chatserver.websocket.model.WebSocketMessage;
import org.springframework.transaction.annotation.Transactional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class LocationService {

    private final LocationRepository locationRepository;
    private final LocationPointRepository locationPointRepository;
    private final MessageRepository messageRepository;
    private final RoomRepository roomRepository;
    private final RoomMembershipService roomMembershipService;
    private final UserService userService;
    private final SimpMessagingTemplate messagingTemplate;

    /**
     * Share current location (one-time)
     */
    @Transactional
    public MessageDTO shareCurrentLocation(String keycloakId, Long roomId, Double latitude, Double longitude, Double accuracy) {
        User user = userService.findByKeycloakId(keycloakId);
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new RuntimeException("Room not found: " + roomId));

        // Verify user is in room
        if (!roomMembershipService.isMember(room.getId(), user.getId())) {
            throw new RuntimeException("User not in room");
        }

        Instant now = Instant.now();

        // Create message
        Message message = Message.builder()
                .room(room)
                .sender(user)
                .type(Message.MessageType.LOCATION)
                .content(new HashMap<>())
                .timestamp(now)
                .isEdited(false)
                .isDeleted(false)
                .build();

        Message savedMessage = messageRepository.save(message);

        // Create location
        Location location = Location.builder()
                .message(savedMessage)
                .user(user)
                .room(room)
                .latitude(latitude)
                .longitude(longitude)
                .accuracy(accuracy)
                .isLive(false)
                .status(Location.LocationStatus.ENDED) // Current location is immediately "ended"
                .startedAt(now)
                .endedAt(now)
                .lastUpdate(now)
                .build();

        Location savedLocation = locationRepository.save(location);

        // Update message content with location data
        Map<String, Object> content = new HashMap<>();
        content.put("location", LocationDTO.forMessageContent(savedLocation));
        savedMessage.setContent(content);
        savedMessage.setLocation(savedLocation);
        messageRepository.save(savedMessage);

        MessageDTO dto = MessageDTO.fromEntity(savedMessage);

        // Broadcast to room
        broadcastToRoom(room.getId(), WebSocketMessage.MessageType.MESSAGE_NEW, dto);

        return dto;
    }

    /**
     * Start live location sharing
     */
    @Transactional
    public MessageDTO startLiveLocation(String keycloakId, Long roomId, Double latitude, Double longitude,
                                        Double accuracy, Integer durationMinutes) {
        User user = userService.findByKeycloakId(keycloakId);
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new RuntimeException("Room not found: " + roomId));

        // Verify user is in room
        if (!roomMembershipService.isMember(room.getId(), user.getId())) {
            throw new RuntimeException("User not in room");
        }

        // Check if user already has active live location in this room
        Optional<Location> existingLive = locationRepository.findActiveLiveLocationByUserAndRoom(user.getId(), roomId);
        if (existingLive.isPresent()) {
            throw new RuntimeException("User already has active live location in this room");
        }

        Instant now = Instant.now();
        Instant expiresAt = now.plusSeconds(durationMinutes * 60L);

        // Create message
        Message message = Message.builder()
                .room(room)
                .sender(user)
                .type(Message.MessageType.LIVE_LOCATION)
                .content(new HashMap<>())
                .timestamp(now)
                .isEdited(false)
                .isDeleted(false)
                .build();

        Message savedMessage = messageRepository.save(message);

        // Create location
        Location location = Location.builder()
                .message(savedMessage)
                .user(user)
                .room(room)
                .latitude(latitude)
                .longitude(longitude)
                .accuracy(accuracy)
                .isLive(true)
                .status(Location.LocationStatus.ACTIVE)
                .durationMinutes(durationMinutes)
                .startedAt(now)
                .expiresAt(expiresAt)
                .lastUpdate(now)
                .points(new ArrayList<>())
                .build();

        // Add initial point
        LocationPoint initialPoint = LocationPoint.builder()
                .location(location)
                .latitude(latitude)
                .longitude(longitude)
                .accuracy(accuracy)
                .recordedAt(now)
                .build();
        location.getPoints().add(initialPoint);

        Location savedLocation = locationRepository.save(location);

        // Update message content with location data
        Map<String, Object> content = new HashMap<>();
        content.put("location", LocationDTO.forMessageContent(savedLocation));
        savedMessage.setContent(content);
        savedMessage.setLocation(savedLocation);
        messageRepository.save(savedMessage);

        MessageDTO dto = MessageDTO.fromEntity(savedMessage);

        // Broadcast to room
        broadcastToRoom(room.getId(), WebSocketMessage.MessageType.MESSAGE_NEW, dto);

        log.info("User {} started live location sharing in room {} for {} minutes",
                user.getId(), roomId, durationMinutes);

        return dto;
    }

    /**
     * Update live location position
     */
    @Transactional
    public void updateLiveLocation(String keycloakId, Long locationId, Double latitude, Double longitude, Double accuracy) {
        User user = userService.findByKeycloakId(keycloakId);
        Location location = locationRepository.findById(locationId)
                .orElseThrow(() -> new RuntimeException("Location not found: " + locationId));

        // Verify ownership
        if (!location.getUser().getId().equals(user.getId())) {
            throw new RuntimeException("Not authorized to update this location");
        }

        // Check if still active
        if (location.getStatus() != Location.LocationStatus.ACTIVE) {
            throw new RuntimeException("Location sharing has ended");
        }

        // Check if expired
        if (location.isExpired()) {
            stopLiveLocationInternal(location, Location.LocationEndReason.EXPIRED);
            throw new RuntimeException("Location sharing has expired");
        }

        // Add new point
        location.addPoint(latitude, longitude, accuracy);
        locationRepository.save(location);

        // Update message content
        Message message = location.getMessage();
        Map<String, Object> content = new HashMap<>(message.getContent());
        content.put("location", LocationDTO.forMessageContent(location));
        message.setContent(content);
        messageRepository.save(message);

        // Broadcast location update
        Map<String, Object> updateData = new HashMap<>();
        updateData.put("locationShareId", location.getId());
        updateData.put("messageId", message.getId());
        updateData.put("latitude", latitude);
        updateData.put("longitude", longitude);
        updateData.put("accuracy", accuracy);
        updateData.put("timestamp", Instant.now());

        broadcastToRoom(location.getRoom().getId(), WebSocketMessage.MessageType.LOCATION_UPDATED, updateData);
    }

    /**
     * Stop live location sharing manually
     */
    @Transactional
    public void stopLiveLocation(String keycloakId, Long locationId) {
        User user = userService.findByKeycloakId(keycloakId);
        Location location = locationRepository.findById(locationId)
                .orElseThrow(() -> new RuntimeException("Location not found: " + locationId));

        // Verify ownership
        if (!location.getUser().getId().equals(user.getId())) {
            throw new RuntimeException("Not authorized to stop this location sharing");
        }

        // Check if still active
        if (location.getStatus() != Location.LocationStatus.ACTIVE) {
            throw new RuntimeException("Location sharing has already ended");
        }

        stopLiveLocationInternal(location, Location.LocationEndReason.STOPPED);

        log.info("User {} stopped live location sharing {}", user.getId(), locationId);
    }

    /**
     * Stop live location due to user going offline
     */
    @Transactional
    public void stopLiveLocationForOfflineUser(Long userId) {
        List<Location> activeLocations = locationRepository.findActiveLiveLocationsByUserId(userId);
        for (Location location : activeLocations) {
            stopLiveLocationInternal(location, Location.LocationEndReason.OFFLINE);
            log.info("Stopped live location {} due to user {} going offline", location.getId(), userId);
        }
    }

    /**
     * Internal method to stop live location
     */
    private void stopLiveLocationInternal(Location location, Location.LocationEndReason reason) {
        location.endSharing(reason);
        locationRepository.save(location);

        // Update message content
        Message message = location.getMessage();
        Map<String, Object> content = new HashMap<>(message.getContent());
        content.put("location", LocationDTO.forMessageContent(location));
        message.setContent(content);
        messageRepository.save(message);

        // Broadcast location ended
        Map<String, Object> endData = new HashMap<>();
        endData.put("locationShareId", location.getId());
        endData.put("messageId", message.getId());
        endData.put("reason", reason.name());

        broadcastToRoom(location.getRoom().getId(), WebSocketMessage.MessageType.LOCATION_SHARE_ENDED, endData);
    }

    /**
     * Get location with full history for replay
     */
    public LocationDTO getLocationWithHistory(String keycloakId, Long locationId) {
        Location location = locationRepository.findByIdWithPoints(locationId)
                .orElseThrow(() -> new RuntimeException("Location not found: " + locationId));
        requireRoomMember(keycloakId, location);
        return LocationDTO.fromEntity(location, true);
    }

    /**
     * Get location points for a time range (for partial replay)
     */
    public List<LocationPointDTO> getLocationPoints(String keycloakId, Long locationId, Instant from, Instant to) {
        Location location = locationRepository.findById(locationId)
                .orElseThrow(() -> new RuntimeException("Location not found: " + locationId));
        requireRoomMember(keycloakId, location);
        return locationPointRepository.findByLocationIdAndTimeRange(locationId, from, to)
                .stream()
                .map(LocationPointDTO::fromEntity)
                .collect(Collectors.toList());
    }

    /** A location track is only visible to members of the room it was shared in. */
    private void requireRoomMember(String keycloakId, Location location) {
        User user = userService.findByKeycloakId(keycloakId);
        if (!roomMembershipService.isMember(location.getRoom().getId(), user.getId())) {
            throw new AccessDeniedException("NOT_ROOM_MEMBER", "You are not a member of this room");
        }
    }

    /**
     * Get all active live locations for a user
     */
    public List<LocationDTO> getActiveLiveLocationsForUser(String keycloakId) {
        User user = userService.findByKeycloakId(keycloakId);
        return locationRepository.findActiveLiveLocationsByUserId(user.getId())
                .stream()
                .map(LocationDTO::fromEntity)
                .collect(Collectors.toList());
    }

    /**
     * Expire all expired live locations (called by scheduler)
     */
    @Transactional
    public int expireExpiredLocations() {
        List<Location> expired = locationRepository.findExpiredLiveLocations(Instant.now());
        for (Location location : expired) {
            stopLiveLocationInternal(location, Location.LocationEndReason.EXPIRED);
            log.info("Auto-expired live location {} for user {}", location.getId(), location.getUser().getId());
        }
        return expired.size();
    }

    private void broadcastToRoom(Long roomId, WebSocketMessage.MessageType type, Object data) {
        WebSocketMessage wsMessage = WebSocketMessage.builder()
                .type(type)
                .data(data)
                .timestamp(Instant.now())
                .build();

        messagingTemplate.convertAndSend("/topic/room." + roomId, wsMessage);
    }
}
