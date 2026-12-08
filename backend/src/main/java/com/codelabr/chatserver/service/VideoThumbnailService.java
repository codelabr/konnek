package com.codelabr.chatserver.service;

import com.codelabr.chatserver.util.FFmpegSafety;
import lombok.extern.slf4j.Slf4j;
import org.bytedeco.javacv.FFmpegFrameGrabber;
import org.bytedeco.javacv.Frame;
import org.bytedeco.javacv.Java2DFrameConverter;
import org.springframework.stereotype.Service;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.File;

@Slf4j
@Service
public class VideoThumbnailService {

    private static final int THUMBNAIL_WIDTH = 320;
    private static final int THUMBNAIL_HEIGHT = 180;
    private static final long DEFAULT_TIMESTAMP_MICROS = 1_000_000; // 1 second into video

    /**
     * Generate a thumbnail from a video file on disk.
     * Uses file-based FFmpegFrameGrabber for efficient native seeking
     * (much faster than in-memory byte array parsing).
     *
     * @param videoFile The video file on disk
     * @return JPEG thumbnail as byte array, or null if generation fails
     */
    public byte[] generateThumbnail(File videoFile) {
        if (videoFile == null || !videoFile.exists() || videoFile.length() == 0) {
            log.warn("Cannot generate thumbnail: video file is missing or empty");
            return null;
        }

        try (FFmpegFrameGrabber grabber = FFmpegSafety.harden(new FFmpegFrameGrabber(videoFile))) {
            grabber.start();

            // Get video duration to choose a good frame
            long durationMicros = grabber.getLengthInTime();
            long targetTimestamp = Math.min(DEFAULT_TIMESTAMP_MICROS, durationMicros / 2);

            // Seek to target timestamp (file-based seeking is very fast)
            if (targetTimestamp > 0) {
                grabber.setTimestamp(targetTimestamp);
            }

            // Grab a frame
            Frame frame = null;
            int attempts = 0;
            while (attempts < 10) {
                frame = grabber.grabImage();
                if (frame != null && frame.image != null) {
                    break;
                }
                attempts++;
            }

            if (frame == null || frame.image == null) {
                log.warn("Could not grab a valid frame from video");
                grabber.stop();
                return null;
            }

            // Convert frame to BufferedImage
            try (Java2DFrameConverter converter = new Java2DFrameConverter()) {
                BufferedImage bufferedImage = converter.convert(frame);

                if (bufferedImage == null) {
                    log.warn("Could not convert frame to BufferedImage");
                    grabber.stop();
                    return null;
                }

                // Resize to thumbnail dimensions while maintaining aspect ratio
                BufferedImage thumbnail = resizeImage(bufferedImage, THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT);

                // Convert to JPEG byte array
                ByteArrayOutputStream outputStream = new ByteArrayOutputStream();
                ImageIO.write(thumbnail, "jpg", outputStream);

                grabber.stop();

                log.info("Generated thumbnail: {}x{} ({} bytes)",
                        thumbnail.getWidth(), thumbnail.getHeight(), outputStream.size());

                return outputStream.toByteArray();
            }

        } catch (Exception e) {
            log.error("Failed to generate video thumbnail: {}", e.getMessage(), e);
            return null;
        }
    }

    /**
     * Resize an image while maintaining aspect ratio.
     */
    private BufferedImage resizeImage(BufferedImage original, int targetWidth, int targetHeight) {
        int originalWidth = original.getWidth();
        int originalHeight = original.getHeight();

        // Calculate scaling factor to fit within target dimensions
        double scaleX = (double) targetWidth / originalWidth;
        double scaleY = (double) targetHeight / originalHeight;
        double scale = Math.min(scaleX, scaleY);

        int newWidth = (int) (originalWidth * scale);
        int newHeight = (int) (originalHeight * scale);

        BufferedImage resized = new BufferedImage(newWidth, newHeight, BufferedImage.TYPE_INT_RGB);
        java.awt.Graphics2D g2d = resized.createGraphics();

        // Use high-quality rendering
        g2d.setRenderingHint(java.awt.RenderingHints.KEY_INTERPOLATION,
                java.awt.RenderingHints.VALUE_INTERPOLATION_BILINEAR);
        g2d.setRenderingHint(java.awt.RenderingHints.KEY_RENDERING,
                java.awt.RenderingHints.VALUE_RENDER_QUALITY);

        g2d.drawImage(original, 0, 0, newWidth, newHeight, null);
        g2d.dispose();

        return resized;
    }
}
