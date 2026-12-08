package com.codelabr.chatserver.dto;

import com.codelabr.chatserver.domain.ExtractionStatus;
import com.codelabr.chatserver.domain.Media;
import lombok.*;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class MediaDTO {
    private Long id;
    private String filename;
    private String mimeType;
    private Long size;
    private String storageUrl;
    private String thumbnailUrl;
    private Boolean isEncrypted;
    private Integer pageCount;
    private Double durationSeconds;
    private Integer imageWidth;
    private Integer imageHeight;
    private String textPreview;
    private ExtractionStatus extractionStatus;

    public static MediaDTO fromEntity(Media media) {
        return MediaDTO.builder()
                .id(media.getId())
                .filename(media.getFilename())
                .mimeType(media.getMimeType())
                .size(media.getSize())
                .storageUrl(media.getStorageUrl())
                .thumbnailUrl(media.getThumbnailUrl())
                .isEncrypted(media.getIsEncrypted())
                .pageCount(media.getPageCount())
                .durationSeconds(media.getDurationSeconds())
                .imageWidth(media.getImageWidth())
                .imageHeight(media.getImageHeight())
                .textPreview(media.getTextPreview())
                .extractionStatus(media.getExtractionStatus())
                .build();
    }
}
