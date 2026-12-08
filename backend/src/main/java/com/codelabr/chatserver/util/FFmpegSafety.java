package com.codelabr.chatserver.util;

import org.bytedeco.javacv.FFmpegFrameGrabber;

/**
 * Restricts FFmpeg when it probes user-uploaded files.
 *
 * Without this, a file labelled video/* can be an HLS or concat playlist that makes FFmpeg fetch internal
 * URLs (SSRF) or read local files into the generated thumbnail. Only local file access and common
 * audio/video demuxers are allowed; anything else simply yields no metadata/thumbnail.
 */
public final class FFmpegSafety {

    private static final String PROTOCOL_WHITELIST = "file";
    private static final String FORMAT_WHITELIST =
            "mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi,mpeg,mpegts,mp3,wav,ogg,flac,aac,amr";

    private FFmpegSafety() {
    }

    public static FFmpegFrameGrabber harden(FFmpegFrameGrabber grabber) {
        grabber.setOption("protocol_whitelist", PROTOCOL_WHITELIST);
        grabber.setOption("format_whitelist", FORMAT_WHITELIST);
        return grabber;
    }
}
