package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.ExtractionStatus;
import com.codelabr.chatserver.domain.Media;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;

@Repository
public interface MediaRepository extends JpaRepository<Media, Long> {

    /** Total stored bytes over all media rows (0 when there are none). */
    @Query("SELECT COALESCE(SUM(m.size), 0) FROM Media m")
    long sumSize();

    long countByCreatedAtGreaterThanEqual(Instant from);

    /**
     * Update extraction metadata fields directly via JPQL, bypassing @Version optimistic locking.
     * This avoids conflicts with MessageService which separately updates media.message.
     */
    @Modifying
    @Query("""
            UPDATE Media m SET
                m.thumbnailKey = :thumbnailKey,
                m.pageCount = :pageCount,
                m.durationSeconds = :durationSeconds,
                m.imageWidth = :imageWidth,
                m.imageHeight = :imageHeight,
                m.textPreview = :textPreview,
                m.extractionStatus = :status
            WHERE m.id = :mediaId
            """)
    void updateExtractionMetadata(
            @Param("mediaId") Long mediaId,
            @Param("thumbnailKey") String thumbnailKey,
            @Param("pageCount") Integer pageCount,
            @Param("durationSeconds") Double durationSeconds,
            @Param("imageWidth") Integer imageWidth,
            @Param("imageHeight") Integer imageHeight,
            @Param("textPreview") String textPreview,
            @Param("status") ExtractionStatus status
    );

    /**
     * Find all media in a room with pagination
     */
    @Query("SELECT m FROM Media m WHERE m.room.id = :roomId ORDER BY m.createdAt DESC")
    Page<Media> findByRoomId(@Param("roomId") Long roomId, Pageable pageable);

    /**
     * Admin media library: optional file-name search and type categories (none selected = all types).
     * Uploader, message and room are fetched in the same query for the table columns.
     */
    @Query(value = """
            SELECT m FROM Media m
            JOIN FETCH m.uploader
            LEFT JOIN FETCH m.message msg
            LEFT JOIN FETCH msg.room
            WHERE (:search IS NULL OR LOWER(m.filename) LIKE :search)
            AND (:anyType = false
                 OR (:image = true AND m.mimeType LIKE 'image/%')
                 OR (:video = true AND m.mimeType LIKE 'video/%')
                 OR (:audio = true AND m.mimeType LIKE 'audio/%')
                 OR (:document = true AND (m.mimeType LIKE '%pdf%' OR m.mimeType LIKE '%document%'
                     OR m.mimeType LIKE '%sheet%' OR m.mimeType LIKE '%presentation%' OR m.mimeType LIKE 'text/%')))
            """,
            countQuery = """
            SELECT COUNT(m) FROM Media m
            WHERE (:search IS NULL OR LOWER(m.filename) LIKE :search)
            AND (:anyType = false
                 OR (:image = true AND m.mimeType LIKE 'image/%')
                 OR (:video = true AND m.mimeType LIKE 'video/%')
                 OR (:audio = true AND m.mimeType LIKE 'audio/%')
                 OR (:document = true AND (m.mimeType LIKE '%pdf%' OR m.mimeType LIKE '%document%'
                     OR m.mimeType LIKE '%sheet%' OR m.mimeType LIKE '%presentation%' OR m.mimeType LIKE 'text/%')))
            """)
    Page<Media> searchForAdmin(@Param("search") String search, @Param("anyType") boolean anyType,
                               @Param("image") boolean image, @Param("video") boolean video,
                               @Param("audio") boolean audio, @Param("document") boolean document,
                               Pageable pageable);

    /**
     * Find photos and videos in a room (mimeType starts with 'image/' or 'video/')
     */
    @Query("SELECT m FROM Media m WHERE m.room.id = :roomId AND (m.mimeType LIKE 'image/%' OR m.mimeType LIKE 'video/%') ORDER BY m.createdAt DESC")
    Page<Media> findPhotosByRoomId(@Param("roomId") Long roomId, Pageable pageable);

    /**
     * Find files in a room (mimeType does NOT start with 'image/' or 'video/')
     */
    @Query("SELECT m FROM Media m WHERE m.room.id = :roomId AND m.mimeType NOT LIKE 'image/%' AND m.mimeType NOT LIKE 'video/%' ORDER BY m.createdAt DESC")
    Page<Media> findFilesByRoomId(@Param("roomId") Long roomId, Pageable pageable);

    /**
     * Count photos and videos in a room
     */
    @Query("SELECT COUNT(m) FROM Media m WHERE m.room.id = :roomId AND (m.mimeType LIKE 'image/%' OR m.mimeType LIKE 'video/%')")
    long countPhotosByRoomId(@Param("roomId") Long roomId);

    /**
     * Count files in a room (excludes images and videos)
     */
    @Query("SELECT COUNT(m) FROM Media m WHERE m.room.id = :roomId AND m.mimeType NOT LIKE 'image/%' AND m.mimeType NOT LIKE 'video/%'")
    long countFilesByRoomId(@Param("roomId") Long roomId);

    // ====== Global file search (across all rooms user participates in) ======

    /**
     * Search files globally across all rooms the user is a participant in.
     * Searches by filename, excludes images and videos.
     */
    @Query(value = """
            SELECT med.* FROM media med
            JOIN room_participants rp ON med.room_id = rp.room_id
            WHERE rp.user_id = :userId
            AND med.mime_type NOT LIKE 'image/%'
            AND med.mime_type NOT LIKE 'video/%'
            AND med.mime_type NOT LIKE 'audio/%'
            AND LOWER(med.filename) LIKE LOWER(CONCAT('%', :keyword, '%'))
            ORDER BY med.created_at DESC
            LIMIT :limit OFFSET :offset
            """, nativeQuery = true)
    List<Media> searchGlobalFilesByFilename(@Param("userId") Long userId, @Param("keyword") String keyword,
                                            @Param("limit") int limit, @Param("offset") int offset);

    /**
     * Count global file search results.
     */
    @Query(value = """
            SELECT COUNT(*) FROM media med
            JOIN room_participants rp ON med.room_id = rp.room_id
            WHERE rp.user_id = :userId
            AND med.mime_type NOT LIKE 'image/%'
            AND med.mime_type NOT LIKE 'video/%'
            AND med.mime_type NOT LIKE 'audio/%'
            AND LOWER(med.filename) LIKE LOWER(CONCAT('%', :keyword, '%'))
            """, nativeQuery = true)
    long countGlobalFilesByFilename(@Param("userId") Long userId, @Param("keyword") String keyword);

    // ====== Analytics aggregation queries ======

    @Query("SELECT COALESCE(SUM(m.size), 0) FROM Media m")
    long totalStorageUsed();

    @Query("SELECT COALESCE(SUM(m.size), 0) FROM Media m WHERE m.uploader.id = :userId")
    long storageUsedByUploader(@Param("userId") Long userId);

    @Query("SELECT COALESCE(SUM(m.size), 0) FROM Media m WHERE m.createdAt > :from AND m.createdAt < :to")
    long totalStorageBetween(@Param("from") Instant from, @Param("to") Instant to);

    @Query("SELECT COUNT(m) FROM Media m WHERE m.createdAt > :from AND m.createdAt < :to")
    long countMediaCreatedBetween(@Param("from") Instant from, @Param("to") Instant to);

    @Query(value = """
            SELECT CASE
                WHEN med.mime_type LIKE 'image/%' THEN 'Images'
                WHEN med.mime_type LIKE 'video/%' THEN 'Videos'
                WHEN med.mime_type LIKE 'audio/%' THEN 'Audio'
                WHEN med.mime_type LIKE '%pdf%' THEN 'PDFs'
                ELSE 'Other'
            END AS category, COUNT(*) AS cnt
            FROM media med WHERE med.created_at > :fromDate AND med.created_at < :toDate
            GROUP BY category ORDER BY cnt DESC
            """, nativeQuery = true)
    List<Object[]> countMediaByTypeBetween(@Param("fromDate") Instant fromDate, @Param("toDate") Instant toDate);

    @Query(value = """
            SELECT DATE(med.created_at) AS day, SUM(med.size) AS total_size
            FROM media med WHERE med.created_at > :fromDate AND med.created_at < :toDate
            GROUP BY DATE(med.created_at) ORDER BY day
            """, nativeQuery = true)
    List<Object[]> storageGrowthByDay(@Param("fromDate") Instant fromDate, @Param("toDate") Instant toDate);

    @Query(value = """
            SELECT med.uploader_id, COUNT(*) AS cnt
            FROM media med WHERE med.created_at > :fromDate AND med.created_at < :toDate
            GROUP BY med.uploader_id ORDER BY cnt DESC LIMIT :limit
            """, nativeQuery = true)
    List<Object[]> findTopUploaders(@Param("fromDate") Instant fromDate, @Param("toDate") Instant toDate, @Param("limit") int limit);

    @Query(value = """
            SELECT med.* FROM media med
            WHERE med.created_at > :fromDate AND med.created_at < :toDate
            ORDER BY med.size DESC LIMIT 1
            """, nativeQuery = true)
    Media findLargestMediaBetween(@Param("fromDate") Instant fromDate, @Param("toDate") Instant toDate);

    /**
     * Maintenance: ids of media no message uses any more, uploaded before {@code uploadedBefore}, in id order after
     * {@code afterId}. A media row is in use when its own message is not deleted, or when a non-deleted message
     * references it in its content ({@code $.mediaId}, or {@code $.images[*].mediaId} of a gallery), which is how
     * gallery images and forwarded attachments point at it. The age limit keeps uploads that are not sent yet.
     */
    @Query(value = """
            SELECT med.id FROM media med
            WHERE med.id > :afterId
            AND med.created_at < :uploadedBefore
            AND NOT EXISTS (SELECT 1 FROM messages own WHERE own.id = med.message_id AND own.is_deleted = false)
            AND NOT EXISTS (
                SELECT 1 FROM messages m
                WHERE m.is_deleted = false
                AND m.timestamp >= med.created_at
                AND (
                    JSON_CONTAINS(m.content, CAST(med.id AS JSON), '$.mediaId')
                    OR JSON_CONTAINS(m.content, JSON_QUOTE(CAST(med.id AS CHAR)), '$.mediaId')
                    OR JSON_CONTAINS(JSON_EXTRACT(m.content, '$.images[*].mediaId'), CAST(med.id AS JSON))
                    OR JSON_CONTAINS(JSON_EXTRACT(m.content, '$.images[*].mediaId'), JSON_QUOTE(CAST(med.id AS CHAR)))
                )
            )
            ORDER BY med.id ASC
            LIMIT :limit
            """, nativeQuery = true)
    List<Long> findUnreferencedIds(@Param("uploadedBefore") Instant uploadedBefore, @Param("afterId") Long afterId,
                                   @Param("limit") int limit);
}
