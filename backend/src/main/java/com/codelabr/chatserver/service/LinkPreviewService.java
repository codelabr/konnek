package com.codelabr.chatserver.service;

import com.codelabr.chatserver.security.SecurityUtils;
import lombok.extern.slf4j.Slf4j;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.jsoup.select.Elements;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.URL;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Slf4j
@Service
public class LinkPreviewService {

    private static final int TIMEOUT_MS = 5000;
    private static final int MAX_BODY_SIZE_BYTES = 5 * 1024 * 1024; // 5MB max response size
    private static final int MAX_REDIRECTS = 5;
    private static final int MAX_TITLE_LENGTH = 200;
    private static final int MAX_DESCRIPTION_LENGTH = 500;

    private static final Pattern YOUTUBE_PATTERN = Pattern.compile(
        "(?:youtube\\.com/watch\\?v=|youtu\\.be/|youtube\\.com/embed/)([a-zA-Z0-9_-]{11})"
    );
    private static final Pattern TWITTER_PATTERN = Pattern.compile(
        "(?:twitter\\.com|x\\.com)/\\w+/status/(\\d+)"
    );

    public Map<String, Object> fetchMetadata(String urlString) throws Exception {
        Map<String, Object> metadata = new HashMap<>();

        // Security: Validate URL to prevent SSRF attacks
        if (!SecurityUtils.isUrlSafeForFetch(urlString)) {
            log.warn("SSRF protection: Blocked unsafe URL: {}", urlString);
            throw new SecurityException("URL is not allowed for security reasons");
        }

        // Validate URL format
        URL url = new URI(urlString).toURL();
        String host = url.getHost().toLowerCase();

        metadata.put("url", urlString);
        metadata.put("domain", host.replaceFirst("^www\\.", ""));

        // Check for special embeds
        String youtubeId = extractYoutubeId(urlString);
        if (youtubeId != null) {
            metadata.put("type", "youtube");
            metadata.put("videoId", youtubeId);
            metadata.put("embedUrl", "https://www.youtube.com/embed/" + youtubeId);
            metadata.put("thumbnailUrl", "https://img.youtube.com/vi/" + youtubeId + "/hqdefault.jpg");
            // Still fetch the page for title
            try {
                Document doc = fetchDocument(urlString);
                metadata.put("title", getMetaContent(doc, "og:title", "title"));
            } catch (Exception e) {
                metadata.put("title", "YouTube Video");
            }
            return metadata;
        }

        String twitterId = extractTwitterId(urlString);
        if (twitterId != null) {
            metadata.put("type", "twitter");
            metadata.put("tweetId", twitterId);
            return metadata;
        }

        // Check if URL is a direct image
        if (isImageUrl(urlString)) {
            metadata.put("type", "image");
            metadata.put("imageUrl", urlString);
            return metadata;
        }

        // Fetch and parse HTML
        Document doc = fetchDocument(urlString);

        // Extract Open Graph metadata with sanitization
        String title = getMetaContent(doc, "og:title", "twitter:title");
        if (title == null || title.isEmpty()) {
            title = doc.title();
        }
        // Security: Sanitize and limit title length
        metadata.put("title", SecurityUtils.sanitizeMetadataContent(title, MAX_TITLE_LENGTH));

        String description = getMetaContent(doc, "og:description", "twitter:description", "description");
        // Security: Sanitize and limit description length
        metadata.put("description", SecurityUtils.sanitizeMetadataContent(description, MAX_DESCRIPTION_LENGTH));

        String image = getMetaContent(doc, "og:image", "twitter:image", "twitter:image:src");
        // Security: Validate and sanitize image URL
        String sanitizedImageUrl = SecurityUtils.sanitizeMetadataUrl(image, url);
        if (sanitizedImageUrl != null) {
            metadata.put("imageUrl", sanitizedImageUrl);
        }

        String siteName = getMetaContent(doc, "og:site_name");
        if (siteName != null) {
            // Security: Sanitize site name
            metadata.put("siteName", SecurityUtils.sanitizeMetadataContent(siteName, 100));
        }

        String ogType = getMetaContent(doc, "og:type");
        metadata.put("type", ogType != null ? SecurityUtils.sanitizeMetadataContent(ogType, 50) : "website");

        // Get favicon with validation
        String favicon = getFavicon(doc, url);
        // Security: Validate favicon URL
        String sanitizedFavicon = SecurityUtils.sanitizeMetadataUrl(favicon, url);
        if (sanitizedFavicon != null) {
            metadata.put("favicon", sanitizedFavicon);
        }

        return metadata;
    }

    private Document fetchDocument(String urlString) throws Exception {
        // Security: Re-validate URL before fetch (defense in depth)
        if (!SecurityUtils.isUrlSafeForFetch(urlString)) {
            throw new SecurityException("URL validation failed before fetch");
        }

        var connection = Jsoup.connect(urlString)
            .userAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")
            .header("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8")
            .header("Accept-Language", "en-US,en;q=0.9")
            // No "br": jsoup cannot decode Brotli; no "Connection": java.net.http (jsoup 1.24+) forbids setting it
            .header("Accept-Encoding", "gzip, deflate")
            .header("Upgrade-Insecure-Requests", "1")
            .header("Sec-Fetch-Dest", "document")
            .header("Sec-Fetch-Mode", "navigate")
            .header("Sec-Fetch-Site", "none")
            .header("Sec-Fetch-User", "?1")
            .timeout(TIMEOUT_MS)
            .maxBodySize(MAX_BODY_SIZE_BYTES) // Security: Limit response size to prevent DoS
            .followRedirects(false); // Security: Disable auto-redirects to validate each hop

        var response = connection.execute();
        int statusCode = response.statusCode();

        // Security: Handle redirects manually with validation
        int redirectCount = 0;
        String currentUrl = urlString;
        while (statusCode >= 300 && statusCode < 400 && redirectCount < MAX_REDIRECTS) {
            String redirectUrl = response.header("Location");
            if (redirectUrl == null || redirectUrl.isEmpty()) {
                break;
            }

            // Resolve relative redirect URLs
            if (redirectUrl.startsWith("/")) {
                URL base = new URI(currentUrl).toURL();
                redirectUrl = base.getProtocol() + "://" + base.getHost() + redirectUrl;
            } else if (!redirectUrl.startsWith("http")) {
                URL base = new URI(currentUrl).toURL();
                redirectUrl = base.getProtocol() + "://" + base.getHost() + "/" + redirectUrl;
            }

            // Security: Validate redirect destination
            if (!SecurityUtils.isUrlSafeForFetch(redirectUrl)) {
                log.warn("SSRF protection: Blocked redirect to unsafe URL: {}", redirectUrl);
                throw new SecurityException("Redirect to disallowed URL");
            }

            currentUrl = redirectUrl;
            response = Jsoup.connect(currentUrl)
                .userAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
                .timeout(TIMEOUT_MS)
                .maxBodySize(MAX_BODY_SIZE_BYTES)
                .followRedirects(false)
                .execute();
            statusCode = response.statusCode();
            redirectCount++;
        }

        if (redirectCount >= MAX_REDIRECTS) {
            throw new RuntimeException("Too many redirects");
        }

        if (statusCode >= 400) {
            log.warn("HTTP {} received when fetching: {}", statusCode, currentUrl);
            throw new RuntimeException("HTTP " + statusCode + " - Unable to fetch page");
        }

        return response.parse();
    }

    private String getMetaContent(Document doc, String... properties) {
        for (String property : properties) {
            // Try og: and twitter: meta tags
            Element metaOg = doc.selectFirst("meta[property=" + property + "]");
            if (metaOg != null) {
                String content = metaOg.attr("content");
                if (content != null && !content.isEmpty()) {
                    return content;
                }
            }

            // Try name attribute
            Element metaName = doc.selectFirst("meta[name=" + property + "]");
            if (metaName != null) {
                String content = metaName.attr("content");
                if (content != null && !content.isEmpty()) {
                    return content;
                }
            }
        }
        return null;
    }

    private String getFavicon(Document doc, URL baseUrl) {
        // Try to find favicon in link tags
        Elements links = doc.select("link[rel~=icon]");
        if (!links.isEmpty()) {
            String href = links.first().attr("href");
            if (href != null && !href.isEmpty()) {
                // Security: Use sanitized URL resolution
                return href; // Will be sanitized by caller
            }
        }
        // Default favicon location
        return "/favicon.ico"; // Will be resolved by caller
    }

    private String extractYoutubeId(String url) {
        Matcher matcher = YOUTUBE_PATTERN.matcher(url);
        if (matcher.find()) {
            return matcher.group(1);
        }
        return null;
    }

    private String extractTwitterId(String url) {
        Matcher matcher = TWITTER_PATTERN.matcher(url);
        if (matcher.find()) {
            return matcher.group(1);
        }
        return null;
    }

    private boolean isImageUrl(String url) {
        String lower = url.toLowerCase();
        return lower.endsWith(".jpg") || lower.endsWith(".jpeg") ||
               lower.endsWith(".png") || lower.endsWith(".gif") ||
               lower.endsWith(".webp") || lower.endsWith(".svg");
    }
}
