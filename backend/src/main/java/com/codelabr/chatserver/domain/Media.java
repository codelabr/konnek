package com.codelabr.chatserver.domain;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "media", indexes = {
    @Index(name = "idx_media_message", columnList = "message_id"),
    @Index(name = "idx_media_uploader", columnList = "uploader_id"),
    @Index(name = "idx_media_room", columnList = "room_id")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Media extends BaseEntity {

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "message_id", nullable = true)
    private Message message;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "uploader_id", nullable = false)
    private User uploader;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "room_id", nullable = true)
    private Room room;

    @Column(nullable = false)
    private String filename;

    @Column(nullable = false)
    private String mimeType;

    @Column(nullable = false)
    private Long size;

    @Column(nullable = false)
    private String storageKey;

    private String thumbnailKey;

    @Column(nullable = false)
    @Builder.Default
    private Boolean isEncrypted = false;

    private String encryptionIv;

    private Integer pageCount;

    private Double durationSeconds;

    private Integer imageWidth;

    private Integer imageHeight;

    @Column(length = 500)
    private String textPreview;

    @Enumerated(EnumType.STRING)
    @Column(length = 20, nullable = false)
    @Builder.Default
    private ExtractionStatus extractionStatus = ExtractionStatus.COMPLETED;

    public String getStorageUrl() {
        return "/api/media/" + getId() + "/download";
    }

    public String getThumbnailUrl() {
        return thumbnailKey != null ? "/api/media/" + getId() + "/thumbnail" : null;
    }
}
