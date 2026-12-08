package com.codelabr.chatserver.service;

import com.codelabr.chatserver.util.MentionText;
import com.codelabr.chatserver.search.MessageSearchService;
import com.codelabr.chatserver.domain.*;
import com.codelabr.chatserver.dto.UniversalSearchResponse;
import com.codelabr.chatserver.dto.UniversalSearchResponse.*;
import com.codelabr.chatserver.dto.UserDTO;
import com.codelabr.chatserver.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class UniversalSearchService {

    private final UserService userService;
    private final RoomRepository roomRepository;
    private final FriendRepository friendRepository;
    private final UserRepository userRepository;
    private final UserSettingsRepository userSettingsRepository;
    private final MessageRepository messageRepository;
    private final MediaRepository mediaRepository;
    private final MessageSearchService messageSearchService;

    private static final int DEFAULT_LIMIT = 3;
    private static final int DEFAULT_MESSAGE_LIMIT = 20;
    private static final int DEFAULT_FILE_LIMIT = 20;
    private static final int MAX_MESSAGE_LIMIT = 100;
    private static final int MAX_FILE_LIMIT = 100;
    private static final int SNIPPET_LENGTH = 100;

    /**
     * Search with specified categories.
     * @param keycloakId Current user's Keycloak ID
     * @param query Search query
     * @param categories Comma-separated list of categories to search: contacts, messages, files, all
     * @param limit Limit for contacts per category
     * @param messageLimit Limit for messages
     * @param fileLimit Limit for files
     * @param messageOffset Offset for messages pagination
     * @param fileOffset Offset for files pagination
     */
    @Transactional(readOnly = true)
    public UniversalSearchResponse search(String keycloakId, String query, String categories,
                                          int limit, int messageLimit, int fileLimit,
                                          int messageOffset, int fileOffset) {
        User currentUser = userService.findByKeycloakId(keycloakId);
        Long userId = currentUser.getId();

        // Normalize query and escape LIKE wildcards
        String searchQuery = com.codelabr.chatserver.util.QueryUtils.escapeLike(query != null ? query.trim() : "");
        int effectiveLimit = limit > 0 ? limit : DEFAULT_LIMIT;
        int effectiveMessageLimit = Math.min(messageLimit > 0 ? messageLimit : DEFAULT_MESSAGE_LIMIT, MAX_MESSAGE_LIMIT);
        int effectiveFileLimit = Math.min(fileLimit > 0 ? fileLimit : DEFAULT_FILE_LIMIT, MAX_FILE_LIMIT);

        // Parse categories
        Set<String> categorySet = parseCategories(categories);
        boolean searchAll = categorySet.contains("all");
        boolean searchContacts = searchAll || categorySet.contains("contacts");
        boolean searchMessages = searchAll || categorySet.contains("messages");
        boolean searchFiles = searchAll || categorySet.contains("files");

        UniversalSearchResponse.UniversalSearchResponseBuilder responseBuilder = UniversalSearchResponse.builder()
                .query(searchQuery);

        // Search contacts if requested
        if (searchContacts) {
            RoomSearchResult rooms = searchRooms(userId, searchQuery, effectiveLimit);
            ChannelSearchResult publicChannels = searchPublicChannels(userId, searchQuery, effectiveLimit);
            FriendSearchResult friends = searchFriends(userId, searchQuery, effectiveLimit);
            StrangerSearchResult strangers = searchStrangers(userId, searchQuery, effectiveLimit);

            responseBuilder
                    .rooms(rooms)
                    .publicChannels(publicChannels)
                    .friends(friends)
                    .strangers(strangers);

            // For "all" tab, also create merged contacts list
            if (searchAll) {
                ContactSearchResult contacts = createMergedContacts(rooms, friends, publicChannels, strangers, effectiveLimit * 4);
                responseBuilder.contacts(contacts);
            }
        } else {
            // Return empty results for contact categories
            responseBuilder
                    .rooms(emptyRoomResult())
                    .publicChannels(emptyChannelResult())
                    .friends(emptyFriendResult())
                    .strangers(emptyStrangerResult());
        }

        // Search messages if requested
        if (searchMessages) {
            MessageSearchResult messages = searchMessagesGlobally(userId, searchQuery, query != null ? query.trim() : "", effectiveMessageLimit, messageOffset);
            responseBuilder.messages(messages);
        } else {
            responseBuilder.messages(emptyMessageResult());
        }

        // Search files if requested
        if (searchFiles) {
            FileSearchResult files = searchFilesGlobally(userId, searchQuery, effectiveFileLimit, fileOffset);
            responseBuilder.files(files);
        } else {
            responseBuilder.files(emptyFileResult());
        }

        return responseBuilder.build();
    }

    /**
     * Simple search without categories (backwards compatible).
     */
    @Transactional(readOnly = true)
    public UniversalSearchResponse search(String keycloakId, String query, int limit) {
        return search(keycloakId, query, "contacts", limit, 0, 0, 0, 0);
    }

    private Set<String> parseCategories(String categories) {
        if (categories == null || categories.isBlank()) {
            return Set.of("all");
        }
        return Arrays.stream(categories.split(","))
                .map(String::trim)
                .map(String::toLowerCase)
                .filter(s -> !s.isEmpty())
                .collect(Collectors.toSet());
    }

    // ========== Contact Search Methods ==========

    private RoomSearchResult searchRooms(Long userId, String query, int limit) {
        if (query.isEmpty()) {
            return emptyRoomResult();
        }

        List<Room> rooms = roomRepository.searchUserRooms(userId, query, PageRequest.of(0, limit + 1));
        long total = roomRepository.countUserRooms(userId, query);
        boolean hasMore = rooms.size() > limit;

        // Collect other participant IDs from DIRECT rooms to batch-check privacy settings
        Set<Long> otherParticipantIds = rooms.stream()
                .filter(r -> r.getType() == Room.RoomType.DIRECT && r.getParticipants() != null)
                .flatMap(r -> r.getParticipants().stream())
                .map(User::getId)
                .filter(id -> !id.equals(userId))
                .collect(Collectors.toSet());
        Set<Long> hiddenStatusUserIds = otherParticipantIds.isEmpty()
                ? Set.of()
                : userSettingsRepository.findUserIdsWithHiddenOnlineStatus(otherParticipantIds);

        List<RoomItem> items = rooms.stream()
                .limit(limit)
                .map(room -> mapRoomToItem(room, userId, hiddenStatusUserIds))
                .collect(Collectors.toList());

        return RoomSearchResult.builder()
                .items(items)
                .total(total)
                .hasMore(hasMore)
                .build();
    }

    private RoomItem mapRoomToItem(Room room, Long currentUserId, Set<Long> hiddenStatusUserIds) {
        RoomItem.RoomItemBuilder builder = RoomItem.builder()
                .id(room.getId())
                .name(room.getName())
                .type(room.getType())
                .avatarUrl(room.getAvatarUrl())
                .avatarPositionX(room.getAvatarPositionX())
                .avatarPositionY(room.getAvatarPositionY())
                .avatarZoom(room.getAvatarZoom());

        // For DIRECT rooms, include the other participant with privacy-aware status
        if (room.getType() == Room.RoomType.DIRECT && room.getParticipants() != null) {
            room.getParticipants().stream()
                    .filter(p -> !p.getId().equals(currentUserId))
                    .findFirst()
                    .ifPresent(otherUser -> {
                        boolean showStatus = !hiddenStatusUserIds.contains(otherUser.getId());
                        builder.otherParticipant(UserDTO.fromEntity(otherUser, showStatus));
                    });
        }

        return builder.build();
    }

    private ChannelSearchResult searchPublicChannels(Long userId, String query, int limit) {
        if (query.isEmpty()) {
            return emptyChannelResult();
        }

        List<Room> channels = roomRepository.searchPublicChannelsNotJoined(userId, query, PageRequest.of(0, limit + 1));
        long total = roomRepository.countPublicChannelsNotJoined(userId, query);
        boolean hasMore = channels.size() > limit;

        List<ChannelItem> items = channels.stream()
                .limit(limit)
                .map(this::mapChannelToItem)
                .collect(Collectors.toList());

        return ChannelSearchResult.builder()
                .items(items)
                .total(total)
                .hasMore(hasMore)
                .build();
    }

    private ChannelItem mapChannelToItem(Room room) {
        int memberCount = room.getParticipants() != null ? room.getParticipants().size() : 0;

        return ChannelItem.builder()
                .id(room.getId())
                .name(room.getName())
                .description(room.getDescription())
                .avatarUrl(room.getAvatarUrl())
                .avatarPositionX(room.getAvatarPositionX())
                .avatarPositionY(room.getAvatarPositionY())
                .avatarZoom(room.getAvatarZoom())
                .memberCount(memberCount)
                .build();
    }

    private FriendSearchResult searchFriends(Long userId, String query, int limit) {
        if (query.isEmpty()) {
            return emptyFriendResult();
        }

        // Fetch more to account for potential duplicates from bidirectional friendship records
        List<Friend> friendships = friendRepository.searchAcceptedFriendships(userId, query, PageRequest.of(0, (limit + 1) * 2));

        // Collect friend user IDs to batch-check privacy settings
        Set<Long> friendUserIds = friendships.stream()
                .map(f -> f.getUser().getId().equals(userId) ? f.getFriend().getId() : f.getUser().getId())
                .collect(Collectors.toSet());
        Set<Long> hiddenStatusUserIds = friendUserIds.isEmpty()
                ? Set.of()
                : userSettingsRepository.findUserIdsWithHiddenOnlineStatus(friendUserIds);

        // Deduplicate by friend's user ID (in case both A→B and B→A records exist)
        Set<Long> seenFriendUserIds = new HashSet<>();
        List<FriendItem> items = friendships.stream()
                .map(f -> mapFriendToItem(f, userId, hiddenStatusUserIds))
                .filter(item -> seenFriendUserIds.add(item.getFriendUserId())) // add returns false if already present
                .limit(limit)
                .collect(Collectors.toList());

        // Count unique friends (divide by 2 if duplicates exist, but use actual deduplicated count)
        long rawTotal = friendRepository.countSearchAcceptedFriends(userId, query);
        // Approximate: if we found duplicates in items, total is likely halved too
        long total = items.size() < friendships.size() / 2 ? rawTotal / 2 : rawTotal;
        boolean hasMore = seenFriendUserIds.size() > limit;

        return FriendSearchResult.builder()
                .items(items)
                .total(total)
                .hasMore(hasMore)
                .build();
    }

    private FriendItem mapFriendToItem(Friend friendship, Long currentUserId, Set<Long> hiddenStatusUserIds) {
        // Get the "other" user from the friendship
        User friend = friendship.getUser().getId().equals(currentUserId)
                ? friendship.getFriend()
                : friendship.getUser();

        // Respect privacy settings - mask status if user has hidden online status
        User.UserStatus effectiveStatus = hiddenStatusUserIds.contains(friend.getId())
                ? User.UserStatus.OFFLINE
                : friend.getStatus();

        return FriendItem.builder()
                .id(friendship.getId())
                .friendUserId(friend.getId())
                .username(friend.getUsername())
                .displayName(friend.getDisplayName())
                .avatarUrl(friend.getAvatarUrl())
                .avatarPositionX(friend.getAvatarPositionX())
                .avatarPositionY(friend.getAvatarPositionY())
                .avatarZoom(friend.getAvatarZoom())
                .status(effectiveStatus)
                .build();
    }

    private StrangerSearchResult searchStrangers(Long userId, String query, int limit) {
        if (query.isEmpty()) {
            return emptyStrangerResult();
        }

        // Get IDs to exclude: current user + all friends
        Set<Long> friendIds = friendRepository.findAcceptedFriendIds(userId);
        Set<Long> excludeIds = new HashSet<>(friendIds);
        excludeIds.add(userId);

        List<User> users = userRepository.searchUsersExcluding(query, excludeIds, PageRequest.of(0, limit + 1));
        long total = userRepository.countSearchUsersExcluding(query, excludeIds);
        boolean hasMore = users.size() > limit;

        List<StrangerItem> items = users.stream()
                .limit(limit)
                .map(this::mapUserToStrangerItem)
                .collect(Collectors.toList());

        return StrangerSearchResult.builder()
                .items(items)
                .total(total)
                .hasMore(hasMore)
                .build();
    }

    private StrangerItem mapUserToStrangerItem(User user) {
        return StrangerItem.builder()
                .id(user.getId())
                .username(user.getUsername())
                .displayName(user.getDisplayName())
                .avatarUrl(user.getAvatarUrl())
                .avatarPositionX(user.getAvatarPositionX())
                .avatarPositionY(user.getAvatarPositionY())
                .avatarZoom(user.getAvatarZoom())
                .build();
    }

    // ========== Merged Contacts for "All" Tab ==========

    private ContactSearchResult createMergedContacts(RoomSearchResult rooms, FriendSearchResult friends,
                                                      ChannelSearchResult channels, StrangerSearchResult strangers,
                                                      int maxItems) {
        List<ContactItem> allContacts = new ArrayList<>();

        // Track user IDs that have been added via DIRECT rooms to avoid duplicates
        Set<Long> addedUserIds = new HashSet<>();

        // Add rooms (prioritize as they represent existing conversations)
        rooms.getItems().forEach(room -> {
            // For DIRECT rooms, track the other participant's user ID
            if (room.getType() == Room.RoomType.DIRECT && room.getOtherParticipant() != null) {
                addedUserIds.add(room.getOtherParticipant().getId());
            }

            allContacts.add(ContactItem.builder()
                .id(room.getId())
                .name(room.getType() == Room.RoomType.DIRECT && room.getOtherParticipant() != null
                        ? room.getOtherParticipant().getDisplayName()
                        : room.getName())
                .subtitle(room.getType() == Room.RoomType.DIRECT && room.getOtherParticipant() != null
                        ? "@" + room.getOtherParticipant().getUsername()
                        : room.getType().name())
                .avatarUrl(room.getType() == Room.RoomType.DIRECT && room.getOtherParticipant() != null
                        ? room.getOtherParticipant().getAvatarUrl()
                        : room.getAvatarUrl())
                .avatarPositionX(room.getType() == Room.RoomType.DIRECT && room.getOtherParticipant() != null
                        ? room.getOtherParticipant().getAvatarPositionX()
                        : room.getAvatarPositionX())
                .avatarPositionY(room.getType() == Room.RoomType.DIRECT && room.getOtherParticipant() != null
                        ? room.getOtherParticipant().getAvatarPositionY()
                        : room.getAvatarPositionY())
                .avatarZoom(room.getType() == Room.RoomType.DIRECT && room.getOtherParticipant() != null
                        ? room.getOtherParticipant().getAvatarZoom()
                        : room.getAvatarZoom())
                .type(ContactItem.ContactType.ROOM)
                .status(room.getType() == Room.RoomType.DIRECT && room.getOtherParticipant() != null
                        ? room.getOtherParticipant().getStatus()
                        : null)
                .build());
        });

        // Add friends (skip if already added as DIRECT room participant)
        friends.getItems().forEach(friend -> {
            // Skip this friend if they were already added via a DIRECT room
            if (addedUserIds.contains(friend.getFriendUserId())) {
                return;
            }
            addedUserIds.add(friend.getFriendUserId());

            allContacts.add(ContactItem.builder()
                .id(friend.getFriendUserId())
                .name(friend.getDisplayName() != null ? friend.getDisplayName() : friend.getUsername())
                .subtitle("@" + friend.getUsername())
                .avatarUrl(friend.getAvatarUrl())
                .avatarPositionX(friend.getAvatarPositionX())
                .avatarPositionY(friend.getAvatarPositionY())
                .avatarZoom(friend.getAvatarZoom())
                .type(ContactItem.ContactType.FRIEND)
                .status(friend.getStatus())
                .build());
        });

        // Add channels
        channels.getItems().forEach(channel -> allContacts.add(ContactItem.builder()
                .id(channel.getId())
                .name(channel.getName())
                .subtitle(channel.getMemberCount() + " members")
                .avatarUrl(channel.getAvatarUrl())
                .avatarPositionX(channel.getAvatarPositionX())
                .avatarPositionY(channel.getAvatarPositionY())
                .avatarZoom(channel.getAvatarZoom())
                .type(ContactItem.ContactType.CHANNEL)
                .build()));

        // Add strangers (skip if already added as DIRECT room participant)
        strangers.getItems().forEach(stranger -> {
            // Skip this stranger if they were already added via a DIRECT room
            if (addedUserIds.contains(stranger.getId())) {
                return;
            }

            allContacts.add(ContactItem.builder()
                .id(stranger.getId())
                .name(stranger.getDisplayName() != null ? stranger.getDisplayName() : stranger.getUsername())
                .subtitle("@" + stranger.getUsername())
                .avatarUrl(stranger.getAvatarUrl())
                .avatarPositionX(stranger.getAvatarPositionX())
                .avatarPositionY(stranger.getAvatarPositionY())
                .avatarZoom(stranger.getAvatarZoom())
                .type(ContactItem.ContactType.STRANGER)
                .build());
        });

        // Limit to maxItems
        List<ContactItem> limitedContacts = allContacts.stream()
                .limit(maxItems)
                .collect(Collectors.toList());

        long total = rooms.getTotal() + friends.getTotal() + channels.getTotal() + strangers.getTotal();
        boolean hasMore = allContacts.size() > maxItems || rooms.isHasMore() || friends.isHasMore()
                || channels.isHasMore() || strangers.isHasMore();

        return ContactSearchResult.builder()
                .items(limitedContacts)
                .total(total)
                .hasMore(hasMore)
                .build();
    }

    // ========== Message Search ==========

    private MessageSearchResult searchMessagesGlobally(Long userId, String query, String rawQuery, int limit, int offset) {
        if (query.isEmpty()) {
            return emptyMessageResult();
        }

        // Meilisearch across the user's rooms (snippets highlighted by the index); SQL LIKE as fallback
        var indexed = messageSearchService.search(userId, rawQuery, roomRepository.findRoomIdsByParticipant(userId),
                null, null, null, limit + 1, offset);
        if (indexed.isPresent()) {
            var hits = indexed.get().hits();
            List<Long> ids = new java.util.ArrayList<>(hits.keySet());
            var byId = ids.isEmpty() ? Map.<Long, Message>of()
                    : messageRepository.findByIdInWithFetch(ids).stream().collect(Collectors.toMap(Message::getId, m -> m));
            List<MessageItem> items = ids.stream()
                    .limit(limit)
                    .map(byId::get)
                    .filter(java.util.Objects::nonNull)
                    .map(msg -> {
                        String snippet = hits.get(msg.getId());
                        MessageItem item = mapMessageToItem(msg, query);
                        if (snippet != null && !snippet.isEmpty()) {
                            item.setSnippet(snippet);
                        }
                        return item;
                    })
                    .collect(Collectors.toList());
            return MessageSearchResult.builder()
                    .items(items)
                    .total(indexed.get().total())
                    .hasMore(ids.size() > limit)
                    .build();
        }

        List<Message> messages = messageRepository.searchGlobalByKeyword(userId, query, limit + 1, offset);
        long total = messageRepository.countGlobalByKeyword(userId, query);
        boolean hasMore = messages.size() > limit;

        List<MessageItem> items = messages.stream()
                .limit(limit)
                .map(msg -> mapMessageToItem(msg, query))
                .collect(Collectors.toList());

        return MessageSearchResult.builder()
                .items(items)
                .total(total)
                .hasMore(hasMore)
                .build();
    }

    private MessageItem mapMessageToItem(Message message, String keyword) {
        String snippet = extractSnippetWithHighlight(message.getContent(), keyword);
        Room room = message.getRoom();
        User sender = message.getSender();

        return MessageItem.builder()
                .id(message.getId())
                .snippet(snippet)
                .senderId(sender.getId())
                .senderName(sender.getDisplayName() != null ? sender.getDisplayName() : sender.getUsername())
                .senderAvatarUrl(sender.getAvatarUrl())
                .roomId(room.getId())
                .roomName(room.getName())
                .roomType(room.getType())
                .timestamp(message.getTimestamp())
                .build();
    }

    /**
     * Convert mention tokens to plain text: {{mention:id:displayName:avatarUrl}} -> @displayName
     */
    private String convertMentionsToPlainText(String text) {
        return MentionText.toPlainText(text);
    }

    /**
     * Extract a snippet (~100 chars) around the keyword with HTML highlighting.
     */
    private String extractSnippetWithHighlight(Map<String, Object> content, String keyword) {
        Object textObj = content.get("text");
        String fileNames = attachmentNames(content);
        boolean textMatches = textObj != null && textObj.toString().toLowerCase().contains(keyword.toLowerCase());
        if (!textMatches && fileNames != null && fileNames.toLowerCase().contains(keyword.toLowerCase())) {
            // A file (or gallery) matched by name: show the name, like the Meilisearch snippets do
            return "📎 " + highlightKeyword(fileNames, keyword);
        }
        if (textObj == null) {
            return fileNames != null ? "📎 " + fileNames : "";
        }
        // Convert mentions to plain text first, before any processing
        String text = convertMentionsToPlainText(textObj.toString());

        // Find keyword position (case-insensitive)
        String lowerText = text.toLowerCase();
        String lowerKeyword = keyword.toLowerCase();
        int keywordIndex = lowerText.indexOf(lowerKeyword);

        if (keywordIndex == -1) {
            // Keyword not found, return beginning of text
            return text.length() > SNIPPET_LENGTH ? text.substring(0, SNIPPET_LENGTH) + "..." : text;
        }

        // Calculate snippet bounds around the keyword
        int halfSnippet = (SNIPPET_LENGTH - keyword.length()) / 2;
        int start = Math.max(0, keywordIndex - halfSnippet);
        int end = Math.min(text.length(), keywordIndex + keyword.length() + halfSnippet);

        // Adjust to not cut words
        if (start > 0) {
            int wordStart = text.lastIndexOf(' ', start);
            if (wordStart > 0) {
                start = wordStart + 1;
            }
        }
        if (end < text.length()) {
            int wordEnd = text.indexOf(' ', end);
            if (wordEnd > 0) {
                end = wordEnd;
            }
        }

        String snippet = text.substring(start, end);

        // Add ellipsis if truncated
        String prefix = start > 0 ? "..." : "";
        String suffix = end < text.length() ? "..." : "";

        // Highlight keyword with <mark> tags (case-insensitive replacement)
        String highlightedSnippet = highlightKeyword(snippet, keyword);

        return prefix + highlightedSnippet + suffix;
    }

    /** File name of an attachment, or the space-joined names of a gallery's images. */
    private String attachmentNames(Map<String, Object> content) {
        if (content.get("filename") instanceof String name && !name.isBlank()) {
            return name;
        }
        if (content.get("images") instanceof List<?> images) {
            String names = images.stream()
                    .filter(Map.class::isInstance)
                    .map(image -> ((Map<?, ?>) image).get("filename"))
                    .filter(name -> name instanceof String str && !str.isBlank())
                    .map(Object::toString)
                    .collect(Collectors.joining(" "));
            return names.isBlank() ? null : names;
        }
        return null;
    }

    private String highlightKeyword(String text, String keyword) {
        // Case-insensitive replacement that preserves original case
        Pattern pattern = Pattern.compile(Pattern.quote(keyword), Pattern.CASE_INSENSITIVE);
        Matcher matcher = pattern.matcher(text);
        StringBuilder result = new StringBuilder();

        while (matcher.find()) {
            matcher.appendReplacement(result, "<mark>" + Matcher.quoteReplacement(matcher.group()) + "</mark>");
        }
        matcher.appendTail(result);

        return result.toString();
    }

    // ========== File Search ==========

    private FileSearchResult searchFilesGlobally(Long userId, String query, int limit, int offset) {
        if (query.isEmpty()) {
            return emptyFileResult();
        }

        List<Media> files = mediaRepository.searchGlobalFilesByFilename(userId, query, limit + 1, offset);
        long total = mediaRepository.countGlobalFilesByFilename(userId, query);
        boolean hasMore = files.size() > limit;

        List<FileItem> items = files.stream()
                .limit(limit)
                .map(this::mapMediaToFileItem)
                .collect(Collectors.toList());

        return FileSearchResult.builder()
                .items(items)
                .total(total)
                .hasMore(hasMore)
                .build();
    }

    private FileItem mapMediaToFileItem(Media media) {
        Room room = media.getRoom();
        User uploader = media.getUploader();
        Message message = media.getMessage();

        return FileItem.builder()
                .id(media.getId())
                .messageId(message != null ? message.getId() : null)
                .filename(media.getFilename())
                .mimeType(media.getMimeType())
                .fileSize(media.getSize())
                .senderId(uploader.getId())
                .senderName(uploader.getDisplayName() != null ? uploader.getDisplayName() : uploader.getUsername())
                .roomId(room != null ? room.getId() : null)
                .roomName(room != null ? room.getName() : null)
                .roomType(room != null ? room.getType() : null)
                .timestamp(media.getCreatedAt())
                .build();
    }

    // ========== Empty Results Helpers ==========

    private RoomSearchResult emptyRoomResult() {
        return RoomSearchResult.builder()
                .items(Collections.emptyList())
                .total(0)
                .hasMore(false)
                .build();
    }

    private ChannelSearchResult emptyChannelResult() {
        return ChannelSearchResult.builder()
                .items(Collections.emptyList())
                .total(0)
                .hasMore(false)
                .build();
    }

    private FriendSearchResult emptyFriendResult() {
        return FriendSearchResult.builder()
                .items(Collections.emptyList())
                .total(0)
                .hasMore(false)
                .build();
    }

    private StrangerSearchResult emptyStrangerResult() {
        return StrangerSearchResult.builder()
                .items(Collections.emptyList())
                .total(0)
                .hasMore(false)
                .build();
    }

    private MessageSearchResult emptyMessageResult() {
        return MessageSearchResult.builder()
                .items(Collections.emptyList())
                .total(0)
                .hasMore(false)
                .build();
    }

    private FileSearchResult emptyFileResult() {
        return FileSearchResult.builder()
                .items(Collections.emptyList())
                .total(0)
                .hasMore(false)
                .build();
    }
}
