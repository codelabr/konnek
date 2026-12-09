package com.codelabr.chatserver.service;

import org.bytedeco.ffmpeg.global.avcodec;
import org.bytedeco.ffmpeg.global.avutil;
import org.bytedeco.javacv.FFmpegFrameGrabber;
import org.bytedeco.javacv.FFmpegFrameRecorder;
import org.bytedeco.javacv.Java2DFrameConverter;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Runs the bundled FFmpeg for real: a thumbnail comes out of an ordinary video, and the hardening in
 * {@code FFmpegSafety} still refuses a playlist disguised as a video after FFmpeg upgrades.
 */
class VideoThumbnailServiceTest {

    @TempDir
    Path dir;

    private final VideoThumbnailService service = new VideoThumbnailService();

    @Test
    void generatesJpegThumbnailFromVideo() throws Exception {
        File video = recordVideo(dir.resolve("clip.mp4").toFile());

        byte[] jpeg = service.generateThumbnail(video);

        assertThat(jpeg).isNotEmpty();
        BufferedImage thumbnail = ImageIO.read(new ByteArrayInputStream(jpeg));
        assertThat(thumbnail).isNotNull();
        assertThat(thumbnail.getWidth()).isPositive();
        assertThat(thumbnail.getHeight()).isPositive();
    }

    @Test
    void refusesHlsPlaylist() throws Exception {
        // An HLS playlist pointing at another file: FFmpeg would follow it (or a URL) unless the demuxer whitelist
        // keeps HLS out. FFmpeg only detects HLS by a playlist file name, which the upload temp files (.tmp) never
        // have, so the whitelist is the second line of defence; the .m3u8 name here makes FFmpeg try.
        File target = recordVideo(dir.resolve("target.mp4").toFile());
        Path upload = dir.resolve("upload.m3u8");
        Files.writeString(upload, """
                #EXTM3U
                #EXT-X-VERSION:3
                #EXT-X-TARGETDURATION:3
                #EXTINF:3.0,
                %s
                #EXT-X-ENDLIST
                """.formatted(target.toURI()));

        // Control: unrestricted FFmpeg does open it as HLS, so the refusal below comes from the whitelist
        try (FFmpegFrameGrabber unrestricted = new FFmpegFrameGrabber(upload.toFile())) {
            unrestricted.start();
            assertThat(unrestricted.getFormat()).contains("hls");
            unrestricted.stop();
        }

        assertThat(service.generateThumbnail(upload.toFile())).isNull();
    }

    /** Writes a 3-second 64x48 MPEG-4 clip (an LGPL encoder, present in every FFmpeg build). */
    private static File recordVideo(File file) throws Exception {
        try (FFmpegFrameRecorder recorder = new FFmpegFrameRecorder(file, 64, 48);
             Java2DFrameConverter converter = new Java2DFrameConverter()) {
            recorder.setFormat("mp4");
            recorder.setVideoCodec(avcodec.AV_CODEC_ID_MPEG4);
            recorder.setPixelFormat(avutil.AV_PIX_FMT_YUV420P);
            recorder.setFrameRate(10);
            recorder.start();
            for (int i = 0; i < 30; i++) {
                BufferedImage frame = new BufferedImage(64, 48, BufferedImage.TYPE_3BYTE_BGR);
                Graphics2D g = frame.createGraphics();
                g.setColor(new Color(i * 8, 120, 200));
                g.fillRect(0, 0, 64, 48);
                g.dispose();
                recorder.record(converter.convert(frame));
            }
            recorder.stop();
        }
        return file;
    }
}
