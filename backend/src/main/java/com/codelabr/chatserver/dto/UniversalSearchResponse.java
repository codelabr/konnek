package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.domain.User;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.List;

/**
 * Response DTO for universal search across rooms, channels, friends, strangers, messages, and files.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UniversalSearchResponse {

    private String query;
    private RoomSearchResult rooms;
    private ChannelSearchResult publicChannels;
    private FriendSearchResult friends;
    private StrangerSearchResult strangers;
    private MessageSearchResult messages;
    private FileSearchResult files;

    // Merged contacts for "All" tab - flat list from all contact categories
    private ContactSearchResult contacts;

    /**
     * Search result for user's existing rooms/conversations.
     */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RoomSearchResult {
        private List<RoomItem> items;
        private long total;
        private boolean hasMore;
    }

    /**
     * Search result for public channels (user not a member).
     */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ChannelSearchResult {
        private List<ChannelItem> items;
        private long total;
        private boolean hasMore;
    }

    /**
     * Search result for friends.
     */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class FriendSearchResult {
        private List<FriendItem> items;
        private long total;
        private boolean hasMore;
    }

    /**
     * Search result for strangers (non-friends).
     */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class StrangerSearchResult {
        private List<StrangerItem> items;
        private long total;
        private boolean hasMore;
    }

    /**
     * Item representing a room in search results.
     */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RoomItem {
        private Long id;
        private String name;
        private Room.RoomType type;
        private String avatarUrl;
        private Integer avatarPositionX;
        private Integer avatarPositionY;
        private Double avatarZoom;
        // For DIRECT rooms, include the other participant's info
        private UserDTO otherParticipant;
    }

    /**
     * Item representing a public channel in search results.
     */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ChannelItem {
        private Long id;
        private String name;
        private String description;
        private String avatarUrl;
        private Integer avatarPositionX;
        private Integer avatarPositionY;
        private Double avatarZoom;
        private int memberCount;
    }

    /**
     * Item representing a friend in search results.
     */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class FriendItem {
        private Long id;  // friendship ID
        private Long friendUserId;  // the friend's user ID
        private String username;
        private String displayName;
        private String avatarUrl;
        private Integer avatarPositionX;
        private Integer avatarPositionY;
        private Double avatarZoom;
        private User.UserStatus status;
    }

    /**
     * Item representing a stranger in search results.
     */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class StrangerItem {
        private Long id;
        private String username;
        private String displayName;
        private String avatarUrl;
        private Integer avatarPositionX;
        private Integer avatarPositionY;
        private Double avatarZoom;
    }

    /**
     * Search result for messages.
     */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class MessageSearchResult {
        private List<MessageItem> items;
        private long total;
        private boolean hasMore;
    }

    /**
     * Search result for files.
     */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class FileSearchResult {
        private List<FileItem> items;
        private long total;
        private boolean hasMore;
    }

    /**
     * Merged contacts search result for "All" tab.
     */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ContactSearchResult {
        private List<ContactItem> items;
        private long total;
        private boolean hasMore;
    }

    /**
     * Item representing a message in search results.
     */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class MessageItem {
        private Long id;
        private String snippet;  // ~100 chars around matched keyword with highlighting
        private Long senderId;
        private String senderName;
        private String senderAvatarUrl;
        private Long roomId;
        private String roomName;
        private Room.RoomType roomType;
        private Instant timestamp;
    }

    /**
     * Item representing a file in search results.
     */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class FileItem {
        private Long id;  // media ID
        private Long messageId;
        private String filename;
        private String mimeType;
        private Long fileSize;
        private Long senderId;
        private String senderName;
        private Long roomId;
        private String roomName;
        private Room.RoomType roomType;
        private Instant timestamp;
    }

    /**
     * Unified contact item for "All" tab (can be room, friend, channel, or stranger).
     */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ContactItem {
        private Long id;
        private String name;
        private String subtitle;  // e.g., "@username", "45 members", "Online"
        private String avatarUrl;
        private Integer avatarPositionX;
        private Integer avatarPositionY;
        private Double avatarZoom;
        private ContactType type;
        private User.UserStatus status;  // For friends

        public enum ContactType {
            ROOM,
            FRIEND,
            CHANNEL,
            STRANGER
        }
    }
}
