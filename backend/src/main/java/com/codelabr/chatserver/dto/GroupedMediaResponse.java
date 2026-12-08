package com.codelabr.chatserver.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class GroupedMediaResponse {
    private List<MediaGroup> groups;
    private long totalElements;
    private int totalPages;
    private int currentPage;
    private boolean hasMore;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class MediaGroup {
        private String dateLabel;  // "Hôm nay", "Yesterday", "15 tháng 1, 2025", etc.
        private String date;       // ISO date string for frontend sorting if needed
        private List<MediaItem> items;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class MediaItem {
        private Long id;
        private String filename;
        private String mimeType;
        private Long size;
        private String url;
        private String thumbnailUrl;
        private String uploadedAt;
        private Long uploaderId;
        private String uploaderName;
        private Integer pageCount;
        private Double durationSeconds;
        private Integer imageWidth;
        private Integer imageHeight;
        private String textPreview;
    }
}
