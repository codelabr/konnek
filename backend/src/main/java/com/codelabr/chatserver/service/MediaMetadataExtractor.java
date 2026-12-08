package com.codelabr.chatserver.service;

import com.codelabr.chatserver.util.FFmpegSafety;
import lombok.extern.slf4j.Slf4j;
import org.bytedeco.javacv.FFmpegFrameGrabber;
import org.springframework.stereotype.Service;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Iterator;
import java.util.Set;

/**
 * Extracts metadata from uploaded files: page counts, durations, dimensions, text previews.
 * Follows VideoThumbnailService pattern — stateless, never throws.
 * Each extraction is wrapped in try-catch; failure logs a warning and returns null for that field.
 */
@Slf4j
@Service
public class MediaMetadataExtractor {

    private static final int TEXT_PREVIEW_MAX_CHARS = 200;
    private static final int PDF_THUMBNAIL_DPI = 72;
    private static final int PDF_THUMBNAIL_MAX_WIDTH = 320;

    /**
     * PDFs larger than this threshold skip first-page thumbnail rendering.
     * PDFBox rendering is CPU-intensive for large/complex documents (5-30s for 30MB+).
     * Page count extraction is still fast regardless of file size.
     */
    private static final long PDF_THUMBNAIL_SIZE_THRESHOLD = 10 * 1024 * 1024; // 10 MB

    /** Known text/code file extensions for textPreview extraction */
    private static final Set<String> TEXT_EXTENSIONS = Set.of(
            "txt", "md", "markdown", "json", "xml", "html", "htm",
            "css", "js", "ts", "jsx", "tsx", "java", "py", "rb",
            "go", "rs", "c", "cpp", "h", "hpp", "cs", "php",
            "sh", "bash", "yml", "yaml", "toml", "ini", "cfg",
            "log", "sql", "r", "swift", "kt", "scala", "lua"
    );

    /**
     * Result record holding all extracted metadata. All fields nullable.
     */
    public record MediaMetadata(
            Integer pageCount,
            Double durationSeconds,
            Integer imageWidth,
            Integer imageHeight,
            String textPreview,
            byte[] thumbnailData
    ) {}

    /**
     * Extract metadata from the given file based on content type and filename.
     *
     * @param file        temp file on disk
     * @param contentType MIME type (e.g., "application/pdf")
     * @param filename    original filename (for extension-based detection)
     * @return MediaMetadata with populated fields; never null, fields may be null
     */
    public MediaMetadata extractMetadata(File file, String contentType, String filename) {
        if (file == null || !file.exists() || file.length() == 0) {
            return new MediaMetadata(null, null, null, null, null, null);
        }

        String mime = contentType != null ? contentType.toLowerCase() : "";
        String ext = getExtension(filename);

        Integer pageCount = null;
        Double durationSeconds = null;
        Integer imageWidth = null;
        Integer imageHeight = null;
        String textPreview = null;
        byte[] thumbnailData = null;

        // PDF
        if (mime.equals("application/pdf")) {
            boolean isLargePdf = file.length() > PDF_THUMBNAIL_SIZE_THRESHOLD;

            try (var document = org.apache.pdfbox.Loader.loadPDF(file)) {
                pageCount = document.getNumberOfPages();

                // Skip thumbnail rendering for large PDFs — renderImageWithDPI is CPU-intensive
                // (5-30s for complex 30MB+ documents). Page count is fast regardless of file size.
                if (!isLargePdf) {
                    var renderer = new org.apache.pdfbox.rendering.PDFRenderer(document);
                    BufferedImage pageImage = renderer.renderImageWithDPI(0, PDF_THUMBNAIL_DPI);

                    // Resize if wider than max
                    if (pageImage.getWidth() > PDF_THUMBNAIL_MAX_WIDTH) {
                        double scale = (double) PDF_THUMBNAIL_MAX_WIDTH / pageImage.getWidth();
                        int newWidth = PDF_THUMBNAIL_MAX_WIDTH;
                        int newHeight = (int) (pageImage.getHeight() * scale);
                        BufferedImage resized = new BufferedImage(newWidth, newHeight, BufferedImage.TYPE_INT_RGB);
                        java.awt.Graphics2D g = resized.createGraphics();
                        g.setRenderingHint(java.awt.RenderingHints.KEY_INTERPOLATION,
                                java.awt.RenderingHints.VALUE_INTERPOLATION_BILINEAR);
                        g.drawImage(pageImage, 0, 0, newWidth, newHeight, null);
                        g.dispose();
                        pageImage = resized;
                    }

                    ByteArrayOutputStream baos = new ByteArrayOutputStream();
                    ImageIO.write(pageImage, "jpg", baos);
                    thumbnailData = baos.toByteArray();

                    log.info("Extracted PDF metadata: {} pages, thumbnail {} bytes", pageCount, thumbnailData.length);
                } else {
                    log.info("Extracted PDF metadata: {} pages (thumbnail skipped, file size {} MB exceeds threshold)",
                            pageCount, file.length() / (1024 * 1024));
                }
            } catch (Exception e) {
                log.warn("Failed to extract PDF metadata: {}", e.getMessage());
            }
        }

        // Video duration
        else if (mime.startsWith("video/")) {
            durationSeconds = extractDurationWithFFmpeg(file, "video");
        }

        // Audio duration
        else if (mime.startsWith("audio/")) {
            durationSeconds = extractDurationWithFFmpeg(file, "audio");
        }

        // Image dimensions (header-only read, no full decode)
        else if (mime.startsWith("image/")) {
            try (ImageInputStream iis = ImageIO.createImageInputStream(file)) {
                if (iis != null) {
                    Iterator<ImageReader> readers = ImageIO.getImageReaders(iis);
                    if (readers.hasNext()) {
                        ImageReader reader = readers.next();
                        try {
                            reader.setInput(iis);
                            imageWidth = reader.getWidth(0);
                            imageHeight = reader.getHeight(0);
                            log.info("Extracted image dimensions: {}x{}", imageWidth, imageHeight);
                        } finally {
                            reader.dispose();
                        }
                    }
                }
            } catch (Exception e) {
                log.warn("Failed to extract image dimensions: {}", e.getMessage());
            }
        }

        // Word (.docx) page count
        else if (mime.equals("application/vnd.openxmlformats-officedocument.wordprocessingml.document")
                || ext.equals("docx")) {
            try (var fis = new java.io.FileInputStream(file);
                 var doc = new org.apache.poi.xwpf.usermodel.XWPFDocument(fis)) {
                var props = doc.getProperties().getExtendedProperties();
                int pages = props.getPages();
                if (pages > 0) {
                    pageCount = pages;
                }
                log.info("Extracted DOCX metadata: {} pages", pageCount);
            } catch (Exception e) {
                log.warn("Failed to extract DOCX metadata: {}", e.getMessage());
            }
        }

        // Excel (.xlsx) sheet count
        else if (mime.equals("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
                || ext.equals("xlsx")) {
            try (var fis = new java.io.FileInputStream(file);
                 var workbook = new org.apache.poi.xssf.usermodel.XSSFWorkbook(fis)) {
                pageCount = workbook.getNumberOfSheets();
                log.info("Extracted XLSX metadata: {} sheets", pageCount);
            } catch (Exception e) {
                log.warn("Failed to extract XLSX metadata: {}", e.getMessage());
            }
        }

        // PowerPoint (.pptx) slide count
        else if (mime.equals("application/vnd.openxmlformats-officedocument.presentationml.presentation")
                || ext.equals("pptx")) {
            try (var fis = new java.io.FileInputStream(file);
                 var ppt = new org.apache.poi.xslf.usermodel.XMLSlideShow(fis)) {
                pageCount = ppt.getSlides().size();
                log.info("Extracted PPTX metadata: {} slides", pageCount);
            } catch (Exception e) {
                log.warn("Failed to extract PPTX metadata: {}", e.getMessage());
            }
        }

        // Text/code files — extract preview
        if (textPreview == null && isTextFile(mime, ext)) {
            textPreview = extractTextPreview(file);
        }

        return new MediaMetadata(pageCount, durationSeconds, imageWidth, imageHeight, textPreview, thumbnailData);
    }

    private Double extractDurationWithFFmpeg(File file, String type) {
        try (FFmpegFrameGrabber grabber = FFmpegSafety.harden(new FFmpegFrameGrabber(file))) {
            grabber.start();
            long durationMicros = grabber.getLengthInTime();
            grabber.stop();
            if (durationMicros > 0) {
                double seconds = durationMicros / 1_000_000.0;
                log.info("Extracted {} duration: {}s", type, String.format("%.1f", seconds));
                return seconds;
            }
        } catch (Exception e) {
            log.warn("Failed to extract {} duration: {}", type, e.getMessage());
        }
        return null;
    }

    private boolean isTextFile(String mime, String ext) {
        if (mime.startsWith("text/")) return true;
        if (mime.equals("application/json") || mime.equals("application/xml")) return true;
        return TEXT_EXTENSIONS.contains(ext);
    }

    private String extractTextPreview(File file) {
        try {
            String content = Files.readString(file.toPath(), StandardCharsets.UTF_8);
            if (content.isEmpty()) return null;
            // Take first TEXT_PREVIEW_MAX_CHARS characters, trim trailing broken lines
            String preview = content.length() <= TEXT_PREVIEW_MAX_CHARS
                    ? content
                    : content.substring(0, TEXT_PREVIEW_MAX_CHARS);
            // Clean up: replace multiple whitespace with single space for compact display
            preview = preview.replaceAll("\\s+", " ").trim();
            return preview.isEmpty() ? null : preview;
        } catch (Exception e) {
            log.warn("Failed to extract text preview: {}", e.getMessage());
            return null;
        }
    }

    private String getExtension(String filename) {
        if (filename == null) return "";
        int dot = filename.lastIndexOf('.');
        return dot >= 0 ? filename.substring(dot + 1).toLowerCase() : "";
    }
}
