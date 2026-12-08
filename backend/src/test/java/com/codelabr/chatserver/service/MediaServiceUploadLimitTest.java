package com.codelabr.chatserver.service;

import com.codelabr.chatserver.config.StorageProperties;
import com.codelabr.chatserver.domain.ServerConfiguration;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.exception.ChatException;
import com.codelabr.chatserver.repository.MediaRepository;
import com.codelabr.chatserver.repository.MessageRepository;
import com.codelabr.chatserver.repository.RoomRepository;
import com.codelabr.chatserver.repository.ServerConfigurationRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.HashOperations;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.util.unit.DataSize;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.HeadObjectRequest;
import software.amazon.awssdk.services.s3.model.HeadObjectResponse;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.core.sync.RequestBody;

import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Upload size limit: the stricter of the admin setting {@code maxFileUploadSizeMB} and the servlet multipart
 * limit, enforced with 413 FILE_TOO_LARGE on multipart uploads and on both presigned steps.
 */
class MediaServiceUploadLimitTest {

    private static final long MB = 1024L * 1024L;
    private static final String KC = "kc-alice";
    private static final long USER_ID = 5L;
    private static final long ROOM_ID = 9L;

    private MediaRepository mediaRepository;
    private RoomMembershipService roomMembershipService;
    private UserService userService;
    private S3Client s3Client;
    private StorageProperties storageProperties;
    private MediaPresignService mediaPresignService;
    private RedisTemplate<String, String> redisTemplate;
    private ServerConfigurationRepository serverConfigurationRepository;
    private MediaService mediaService;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        mediaRepository = mock(MediaRepository.class);
        roomMembershipService = mock(RoomMembershipService.class);
        userService = mock(UserService.class);
        s3Client = mock(S3Client.class);
        storageProperties = mock(StorageProperties.class);
        mediaPresignService = mock(MediaPresignService.class);
        redisTemplate = mock(RedisTemplate.class);
        serverConfigurationRepository = mock(ServerConfigurationRepository.class);
        mediaService = new MediaService(mediaRepository, mock(MessageRepository.class), mock(RoomRepository.class),
                roomMembershipService, userService, s3Client, storageProperties,
                mock(MediaJobService.class), mediaPresignService, redisTemplate,
                mock(DateFormatterService.class), serverConfigurationRepository);

        User user = mock(User.class);
        when(user.getId()).thenReturn(USER_ID);
        when(userService.findByKeycloakId(KC)).thenReturn(user);
        when(roomMembershipService.isMember(ROOM_ID, USER_ID)).thenReturn(true);
        when(storageProperties.getMaxStorageBytes()).thenReturn(Long.MAX_VALUE);
        when(storageProperties.getMaxUserStorageBytes()).thenReturn(Long.MAX_VALUE);
        when(mediaPresignService.isEnabled()).thenReturn(true);
    }

    private void configureAdminLimitMb(Long mb) {
        when(serverConfigurationRepository.findFirstByOrderByIdAsc())
                .thenReturn(Optional.of(ServerConfiguration.builder().maxFileUploadSizeMB(mb).build()));
    }

    @Test
    void adminLimitWinsWhenStricterThanMultipartLimit() {
        configureAdminLimitMb(10L);
        assertThat(mediaService.maxUploadBytes()).isEqualTo(10 * MB);
    }

    @Test
    void multipartLimitWinsWhenStricterThanAdminLimit() {
        configureAdminLimitMb(500L);
        ReflectionTestUtils.setField(mediaService, "multipartMaxFileSize", DataSize.ofMegabytes(100));
        assertThat(mediaService.maxUploadBytes()).isEqualTo(100 * MB);
    }

    @Test
    void missingAdminSettingFallsBackToMultipartLimit() {
        when(serverConfigurationRepository.findFirstByOrderByIdAsc()).thenReturn(Optional.empty());
        assertThat(mediaService.maxUploadBytes()).isEqualTo(100 * MB);
        configureAdminLimitMb(null);
        assertThat(mediaService.maxUploadBytes()).isEqualTo(100 * MB);
    }

    @Test
    void multipartUploadOverTheAdminLimitIs413AndNothingIsStored() {
        configureAdminLimitMb(1L);
        var file = new MockMultipartFile("file", "big.bin", "application/octet-stream", new byte[(int) MB + 1]);

        assertThatThrownBy(() -> mediaService.uploadMedia(KC, file, ROOM_ID, null))
                .isInstanceOfSatisfying(ChatException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(HttpStatus.PAYLOAD_TOO_LARGE);
                    assertThat(e.getErrorCode()).isEqualTo("FILE_TOO_LARGE");
                    assertThat(e.getMessage()).contains("1 MB");
                });
        verify(s3Client, never()).putObject(any(PutObjectRequest.class), any(RequestBody.class));
    }

    @Test
    void userAvatarOverTheLimitIs413AndNothingIsStored() {
        configureAdminLimitMb(1L);
        var file = new MockMultipartFile("file", "me.png", "image/png", new byte[(int) MB + 1]);

        assertThatThrownBy(() -> mediaService.uploadUserAvatar(KC, file))
                .isInstanceOfSatisfying(ChatException.class, e -> {
                    assertThat(e.getStatus()).isEqualTo(HttpStatus.PAYLOAD_TOO_LARGE);
                    assertThat(e.getErrorCode()).isEqualTo("FILE_TOO_LARGE");
                });
        verify(s3Client, never()).putObject(any(PutObjectRequest.class), any(RequestBody.class));
    }

    @Test
    void coverPhotoOverTheLimitIs413AndNothingIsStored() {
        configureAdminLimitMb(1L);
        var file = new MockMultipartFile("file", "cover.jpg", "image/jpeg", new byte[(int) MB + 1]);

        assertThatThrownBy(() -> mediaService.uploadCoverPhoto(KC, file))
                .isInstanceOfSatisfying(ChatException.class,
                        e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.PAYLOAD_TOO_LARGE));
        verify(s3Client, never()).putObject(any(PutObjectRequest.class), any(RequestBody.class));
    }

    @Test
    void avatarWithinTheLimitIsStored() {
        configureAdminLimitMb(1L);
        var file = new MockMultipartFile("file", "me.png", "image/png", new byte[(int) MB]);

        assertThat(mediaService.uploadUserAvatar(KC, file)).startsWith("/api/media/user-avatars/");
        verify(s3Client).putObject(any(PutObjectRequest.class), any(RequestBody.class));
    }

    @Test
    void presignedUploadUrlIsRefusedForADeclaredSizeOverTheLimit() {
        configureAdminLimitMb(10L);

        assertThatThrownBy(() -> mediaService.createPresignedUpload(KC, ROOM_ID, "big.mp4", 10 * MB + 1, "video/mp4"))
                .isInstanceOfSatisfying(ChatException.class,
                        e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.PAYLOAD_TOO_LARGE));
        verify(mediaPresignService, never()).presignUpload(anyString(), anyString());
    }

    @Test
    @SuppressWarnings("unchecked")
    void presignedCompleteDeletesAnObjectThatTurnedOutTooLarge() {
        configureAdminLimitMb(10L);
        HashOperations<String, Object, Object> hashOps = mock(HashOperations.class);
        when(redisTemplate.<Object, Object>opsForHash()).thenReturn(hashOps);
        when(hashOps.entries("upload:pending:key-1")).thenReturn(Map.of(
                "userId", String.valueOf(USER_ID), "roomId", String.valueOf(ROOM_ID),
                "filename", "big.mp4", "contentType", "video/mp4"));
        when(s3Client.headObject(any(HeadObjectRequest.class)))
                .thenReturn(HeadObjectResponse.builder().contentLength(10 * MB + 1).build());

        assertThatThrownBy(() -> mediaService.completePresignedUpload(KC, "key-1", null))
                .isInstanceOfSatisfying(ChatException.class,
                        e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.PAYLOAD_TOO_LARGE));
        verify(s3Client).deleteObject(any(DeleteObjectRequest.class));
        verify(redisTemplate).delete("upload:pending:key-1");
        verify(mediaRepository, never()).save(any());
    }

    @Test
    void uploadAtExactlyTheLimitPassesTheSizeCheck() {
        configureAdminLimitMb(10L);
        when(mediaRepository.totalStorageUsed()).thenReturn(0L);
        when(mediaRepository.storageUsedByUploader(anyLong())).thenReturn(0L);
        when(mediaPresignService.presignUpload(anyString(), anyString())).thenReturn(Optional.of("https://put"));
        @SuppressWarnings("unchecked")
        HashOperations<String, Object, Object> hashOps = mock(HashOperations.class);
        when(redisTemplate.<Object, Object>opsForHash()).thenReturn(hashOps);

        var result = mediaService.createPresignedUpload(KC, ROOM_ID, "ok.mp4", 10 * MB, "video/mp4");

        assertThat(result).isPresent();
        assertThat(result.get()).containsEntry("uploadUrl", "https://put");
    }
}
