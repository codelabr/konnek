package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.Media;
import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.exception.BadRequestException;
import com.codelabr.chatserver.repository.AnalyticsBucketRepository;
import com.codelabr.chatserver.repository.AnalyticsBucketRepository.Series;
import com.codelabr.chatserver.repository.MediaRepository;
import com.codelabr.chatserver.repository.MessageRepository;
import com.codelabr.chatserver.repository.RoomRepository;
import com.codelabr.chatserver.repository.UserRepository;
import org.springframework.transaction.annotation.Transactional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Admin analytics for a time range. Counts use UTC instants; day and hour series are grouped in the viewer's
 * IANA time zone ({@link Range#zone()}), so a per-day count is the count of that local calendar day.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AnalyticsService {

    static final Duration DEFAULT_RANGE = Duration.ofDays(30);
    static final Duration MAX_RANGE = Duration.ofDays(366);
    private static final String DIRECT_ROOM_SEPARATOR = " ↔ ";

    private final UserRepository userRepository;
    private final MessageRepository messageRepository;
    private final RoomRepository roomRepository;
    private final MediaRepository mediaRepository;
    private final AnalyticsBucketRepository bucketRepository;

    /** A validated analytics range: [from, to) in UTC plus the zone used for day/hour grouping. */
    public record Range(Instant from, Instant to, ZoneId zone) {

        /**
         * Defaults: the last 30 days up to now, UTC. Rejects an unknown time zone, an empty or inverted range,
         * and ranges longer than {@link #MAX_RANGE}.
         */
        public static Range of(Instant from, Instant to, String timeZone, Instant now) {
            ZoneId zone;
            try {
                zone = timeZone == null || timeZone.isBlank() ? ZoneOffset.UTC : ZoneId.of(timeZone.trim());
            } catch (java.time.DateTimeException e) {
                throw new BadRequestException("INVALID_TIME_ZONE", "Unknown time zone: " + timeZone);
            }
            Instant end = to != null ? to : now;
            Instant start = from != null ? from : end.minus(DEFAULT_RANGE);
            if (!start.isBefore(end)) {
                throw new BadRequestException("INVALID_RANGE", "'from' must be before 'to'");
            }
            if (Duration.between(start, end).compareTo(MAX_RANGE) > 0) {
                throw new BadRequestException("RANGE_TOO_LARGE", "The range can be at most " + MAX_RANGE.toDays() + " days");
            }
            return new Range(start, end, zone);
        }
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getOverview(Range range) {
        long totalUsers = userRepository.count();
        long totalMessages = messageRepository.countMessagesCreatedBetween(range.from(), range.to());
        long activeRooms = roomRepository.countActiveRoomsBetween(range.from(), range.to());
        long totalStorage = mediaRepository.totalStorageUsed();

        // Growth against the previous period of the same length
        Instant prevFrom = range.from().minus(Duration.between(range.from(), range.to()));
        long prevMessages = messageRepository.countMessagesCreatedBetween(prevFrom, range.from());
        double messageGrowth = prevMessages > 0 ?
                ((double) (totalMessages - prevMessages) / prevMessages) * 100 : 0;

        Map<String, Long> messageTimeline = dailySeries(Series.MESSAGES, range);

        List<Object[]> topRoomRows = messageRepository.findTopRoomsByMessageCount(range.from(), range.to(), 10);
        Map<Long, RoomLabel> labels = roomLabels(topRoomRows.stream().map(row -> ((Number) row[0]).longValue()).toList());
        List<Map<String, Object>> topRooms = new ArrayList<>();
        for (Object[] row : topRoomRows) {
            Long roomId = ((Number) row[0]).longValue();
            RoomLabel label = labels.getOrDefault(roomId, RoomLabel.UNKNOWN);
            Map<String, Object> roomMap = new HashMap<>();
            roomMap.put("roomId", roomId);
            roomMap.put("roomName", label.name());
            roomMap.put("roomType", label.type());
            roomMap.put("messageCount", ((Number) row[1]).longValue());
            topRooms.add(roomMap);
        }

        Map<String, Object> result = new HashMap<>();
        result.put("totalUsers", totalUsers);
        result.put("totalMessages", totalMessages);
        result.put("messageGrowth", messageGrowth);
        result.put("activeRooms", activeRooms);
        result.put("totalStorage", totalStorage);
        result.put("messageTimeline", messageTimeline);
        result.put("topRooms", topRooms);
        return result;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getUserAnalytics(Range range) {
        long totalUsers = userRepository.count();
        long newUsers = userRepository.countUsersCreatedBetween(range.from(), range.to());
        // Distinct users who sent at least one message in the range (not a per-day average)
        long activeUsers = messageRepository.countDistinctSendersBetween(range.from(), range.to());

        List<Object[]> topSenderRows = messageRepository.findTopSenders(range.from(), range.to(), 10);
        Map<Long, User> senders = usersById(topSenderRows);
        List<Map<String, Object>> topContributors = new ArrayList<>();
        for (Object[] row : topSenderRows) {
            User u = senders.get(((Number) row[0]).longValue());
            if (u != null) {
                Map<String, Object> contributorMap = new HashMap<>();
                contributorMap.put("userId", u.getId());
                contributorMap.put("username", u.getUsername());
                contributorMap.put("displayName", u.getDisplayName());
                contributorMap.put("messageCount", ((Number) row[1]).longValue());
                topContributors.add(contributorMap);
            }
        }

        Map<String, Object> result = new HashMap<>();
        result.put("totalUsers", totalUsers);
        result.put("newUsers", newUsers);
        result.put("activeUsers", activeUsers);
        result.put("topContributors", topContributors);
        result.put("userGrowthTimeline", dailySeries(Series.USERS, range));
        return result;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getMessageAnalytics(Range range) {
        long totalMessages = messageRepository.countMessagesCreatedBetween(range.from(), range.to());
        long mediaMessages = messageRepository.countMediaMessagesBetween(range.from(), range.to());
        long textMessages = totalMessages - mediaMessages;

        long uniqueSenders = messageRepository.countDistinctSendersBetween(range.from(), range.to());
        double avgMessagesPerUser = uniqueSenders > 0 ? (double) totalMessages / uniqueSenders : 0;

        List<AnalyticsBucketRepository.Bucket> buckets =
                bucketRepository.buckets(Series.MESSAGES, range.from(), range.to());
        Map<Integer, Long> hourlyDistribution = AnalyticsTimeSeries.perLocalHourOfDay(buckets, range.zone());
        int peakHour = 0;
        long peakCount = 0;
        for (Map.Entry<Integer, Long> entry : hourlyDistribution.entrySet()) {
            if (entry.getValue() > peakCount) {
                peakCount = entry.getValue();
                peakHour = entry.getKey();
            }
        }

        Map<String, Object> result = new HashMap<>();
        result.put("totalMessages", totalMessages);
        result.put("textMessages", textMessages);
        result.put("mediaMessages", mediaMessages);
        result.put("avgMessagesPerUser", avgMessagesPerUser);
        result.put("peakHour", peakHour);
        result.put("messageVolumeTimeline",
                AnalyticsTimeSeries.perLocalDay(buckets, range.zone(), range.from(), range.to()));
        result.put("hourlyDistribution", hourlyDistribution);
        return result;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getRoomAnalytics(Range range) {
        long totalRooms = roomRepository.count();
        Double avgMembers = roomRepository.avgMembersPerRoom();
        double avgMembersPerRoom = avgMembers != null ? avgMembers : 0;
        long emptyRooms = roomRepository.countEmptyRooms();

        List<Object[]> roomRows = messageRepository.findTopRoomsByMessageCount(range.from(), range.to(), 100);
        Map<Long, RoomLabel> labels = roomLabels(roomRows.stream().map(row -> ((Number) row[0]).longValue()).toList());
        List<Map<String, Object>> roomActivityRanking = new ArrayList<>();
        for (Object[] row : roomRows) {
            Long roomId = ((Number) row[0]).longValue();
            RoomLabel label = labels.get(roomId);
            if (label == null) {
                continue;
            }
            Map<String, Object> activityMap = new HashMap<>();
            activityMap.put("roomId", roomId);
            activityMap.put("roomName", label.name());
            activityMap.put("roomType", label.type());
            activityMap.put("memberCount", roomRepository.countRoomMembers(roomId));
            activityMap.put("messageCount", ((Number) row[1]).longValue());
            roomActivityRanking.add(activityMap);
        }

        Map<String, Object> result = new HashMap<>();
        result.put("totalRooms", totalRooms);
        result.put("avgMembersPerRoom", avgMembersPerRoom);
        result.put("emptyRooms", emptyRooms);
        result.put("roomActivityRanking", roomActivityRanking);
        result.put("roomCreationTimeline", dailySeries(Series.ROOMS, range));
        return result;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getMediaAnalytics(Range range) {
        long totalFiles = mediaRepository.countMediaCreatedBetween(range.from(), range.to());
        long totalStorage = mediaRepository.totalStorageBetween(range.from(), range.to());

        Map<String, Long> fileTypeDistribution = new LinkedHashMap<>();
        for (Object[] row : mediaRepository.countMediaByTypeBetween(range.from(), range.to())) {
            fileTypeDistribution.put((String) row[0], ((Number) row[1]).longValue());
        }

        List<Object[]> uploaderRows = mediaRepository.findTopUploaders(range.from(), range.to(), 10);
        Map<Long, User> uploaders = usersById(uploaderRows);
        List<Map<String, Object>> topUploaders = new ArrayList<>();
        for (Object[] row : uploaderRows) {
            User uploader = uploaders.get(((Number) row[0]).longValue());
            if (uploader != null) {
                Map<String, Object> uploaderMap = new HashMap<>();
                uploaderMap.put("userId", uploader.getId());
                uploaderMap.put("username", uploader.getUsername());
                uploaderMap.put("displayName", uploader.getDisplayName());
                uploaderMap.put("uploadCount", ((Number) row[1]).longValue());
                topUploaders.add(uploaderMap);
            }
        }

        Media largestMedia = mediaRepository.findLargestMediaBetween(range.from(), range.to());
        Map<String, Object> largestFile = null;
        if (largestMedia != null) {
            largestFile = Map.of(
                    "filename", largestMedia.getFilename(),
                    "size", largestMedia.getSize(),
                    "mimeType", largestMedia.getMimeType()
            );
        }

        Map<String, Object> result = new HashMap<>();
        result.put("totalFiles", totalFiles);
        result.put("totalStorage", totalStorage);
        result.put("fileTypeDistribution", fileTypeDistribution);
        result.put("storageGrowthTimeline", dailySeries(Series.MEDIA_BYTES, range));
        result.put("topUploaders", topUploaders);
        result.put("largestFile", largestFile);
        return result;
    }

    private Map<String, Long> dailySeries(Series series, Range range) {
        return AnalyticsTimeSeries.perLocalDay(
                bucketRepository.buckets(series, range.from(), range.to()), range.zone(), range.from(), range.to());
    }

    private Map<Long, User> usersById(List<Object[]> rows) {
        List<Long> ids = rows.stream().map(row -> ((Number) row[0]).longValue()).toList();
        return userRepository.findAllById(ids).stream().collect(Collectors.toMap(User::getId, Function.identity()));
    }

    record RoomLabel(String name, String type) {
        static final RoomLabel UNKNOWN = new RoomLabel("Unknown", null);
    }

    /**
     * Names for the analytics tables. A direct room's stored name is not meaningful to an admin (it is either
     * empty or the name one participant sees), so it is shown as "Alice Nguyen ↔ Konnek Admin" instead.
     */
    private Map<Long, RoomLabel> roomLabels(Collection<Long> roomIds) {
        if (roomIds.isEmpty()) {
            return Map.of();
        }
        Map<Long, List<String>> directParticipants = new HashMap<>();
        for (Object[] row : roomRepository.findDirectRoomParticipants(roomIds)) {
            Long roomId = ((Number) row[0]).longValue();
            String username = (String) row[2];
            String displayName = (String) row[3];
            directParticipants.computeIfAbsent(roomId, id -> new ArrayList<>())
                    .add(displayName != null && !displayName.isBlank() ? displayName : username);
        }
        Map<Long, RoomLabel> labels = new HashMap<>();
        for (Room room : roomRepository.findAllById(roomIds)) {
            String type = room.getType() != null ? room.getType().name() : null;
            labels.put(room.getId(), new RoomLabel(displayName(room, directParticipants.get(room.getId())), type));
        }
        return labels;
    }

    static String displayName(Room room, List<String> directParticipantNames) {
        if (room.getType() == Room.RoomType.DIRECT && directParticipantNames != null && !directParticipantNames.isEmpty()) {
            return directParticipantNames.stream().sorted(String.CASE_INSENSITIVE_ORDER)
                    .collect(Collectors.joining(DIRECT_ROOM_SEPARATOR));
        }
        return room.getName() != null && !room.getName().isBlank() ? room.getName() : "Unnamed room";
    }
}
