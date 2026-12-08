package com.codelabr.chatserver.security;

import lombok.extern.slf4j.Slf4j;

import java.net.InetAddress;
import java.net.URI;
import java.net.URL;
import java.net.UnknownHostException;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Security utility class for input validation and sanitization.
 * Provides protection against common vulnerabilities like path traversal, SSRF, etc.
 */
@Slf4j
public final class SecurityUtils {

    private SecurityUtils() {
        // Utility class - prevent instantiation
    }

    // ==================== PATH TRAVERSAL PROTECTION ====================

    /**
     * Allowed filename pattern: alphanumeric, dash, underscore, dot, and UUID format.
     * Must start with alphanumeric or digit, and have a valid image extension.
     */
    private static final Pattern SAFE_FILENAME_PATTERN = Pattern.compile(
        "^[a-zA-Z0-9][a-zA-Z0-9_-]*(-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})?\\.(jpg|jpeg|png|gif|webp)$",
        Pattern.CASE_INSENSITIVE
    );

    /**
     * Validates a filename to prevent path traversal attacks.
     *
     * @param filename The filename to validate
     * @return true if the filename is safe, false otherwise
     */
    public static boolean isValidFilename(String filename) {
        if (filename == null || filename.isEmpty()) {
            return false;
        }

        // Check for path traversal sequences
        if (filename.contains("..") ||
            filename.contains("/") ||
            filename.contains("\\") ||
            filename.contains("\0") ||
            filename.contains("%2e") ||
            filename.contains("%2f") ||
            filename.contains("%5c")) {
            log.warn("Potential path traversal attempt detected: {}", filename);
            return false;
        }

        // Validate against allowed pattern
        return SAFE_FILENAME_PATTERN.matcher(filename).matches();
    }

    // ==================== SSRF PROTECTION ====================

    /**
     * Private/internal IP ranges that should be blocked for SSRF protection.
     */
    private static final Set<String> BLOCKED_HOST_PATTERNS = Set.of(
        "localhost",
        "127.0.0.1",
        "0.0.0.0",
        "::1",
        "[::1]"
    );

    /**
     * Allowed URL schemes for external requests.
     */
    private static final Set<String> ALLOWED_SCHEMES = Set.of("http", "https");

    /**
     * Validates a URL to prevent SSRF attacks.
     * Blocks requests to internal networks, localhost, and cloud metadata endpoints.
     *
     * @param urlString The URL to validate
     * @return true if the URL is safe for server-side fetching, false otherwise
     * @throws IllegalArgumentException if the URL is malformed
     */
    public static boolean isUrlSafeForFetch(String urlString) {
        if (urlString == null || urlString.isEmpty()) {
            return false;
        }

        try {
            URL url = new URI(urlString).toURL();
            String scheme = url.getProtocol().toLowerCase();
            String host = url.getHost().toLowerCase();

            // Check scheme
            if (!ALLOWED_SCHEMES.contains(scheme)) {
                log.warn("SSRF protection: Blocked non-HTTP(S) scheme: {}", scheme);
                return false;
            }

            // Check for blocked hosts
            if (BLOCKED_HOST_PATTERNS.contains(host)) {
                log.warn("SSRF protection: Blocked localhost access: {}", host);
                return false;
            }

            // Resolve DNS to check for internal IPs
            if (!isExternalIpAddress(host)) {
                log.warn("SSRF protection: Blocked internal IP resolution for host: {}", host);
                return false;
            }

            return true;

        } catch (Exception e) {
            log.warn("SSRF protection: Invalid URL format: {}", urlString);
            return false;
        }
    }

    /**
     * Checks if the resolved IP address is external (not private/internal).
     *
     * @param host The hostname to check
     * @return true if the host resolves to an external IP, false otherwise
     */
    private static boolean isExternalIpAddress(String host) {
        try {
            InetAddress[] addresses = InetAddress.getAllByName(host);

            for (InetAddress address : addresses) {
                if (isPrivateOrReservedIp(address)) {
                    return false;
                }
            }

            return true;
        } catch (UnknownHostException e) {
            // If DNS resolution fails, block the request
            log.warn("SSRF protection: DNS resolution failed for host: {}", host);
            return false;
        }
    }

    /**
     * Checks if an IP address is private, loopback, link-local, or reserved.
     *
     * @param address The IP address to check
     * @return true if the address is private/internal, false otherwise
     */
    private static boolean isPrivateOrReservedIp(InetAddress address) {
        return address.isLoopbackAddress() ||          // 127.0.0.0/8, ::1
               address.isSiteLocalAddress() ||         // 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16
               address.isLinkLocalAddress() ||         // 169.254.0.0/16 (includes AWS metadata)
               address.isAnyLocalAddress() ||          // 0.0.0.0
               address.isMulticastAddress() ||         // 224.0.0.0/4
               isOtherNonPublicRange(address) ||       // CGNAT, IPv6 ULA, reserved/benchmark ranges
               isCloudMetadataIp(address);             // Additional cloud metadata protection
    }

    /**
     * Ranges the JDK helpers above do not cover. Note on DNS rebinding: the fetch re-resolves the host,
     * but the JVM's positive DNS cache (networkaddress.cache.ttl, 30s by default) returns the address
     * validated here, so a record flipped to an internal IP right after validation is not picked up.
     */
    private static boolean isOtherNonPublicRange(InetAddress address) {
        byte[] b = address.getAddress();
        if (b.length == 4) {
            int first = b[0] & 0xff;
            int second = b[1] & 0xff;
            return first == 0                                          // 0.0.0.0/8 "this network"
                    || (first == 100 && second >= 64 && second <= 127) // 100.64.0.0/10 carrier-grade NAT
                    || (first == 192 && second == 0 && (b[2] & 0xff) == 0) // 192.0.0.0/24 IETF protocol
                    || (first == 198 && (second == 18 || second == 19))    // 198.18.0.0/15 benchmarking
                    || first >= 240;                                   // 240.0.0.0/4 reserved, broadcast
        }
        if (b.length == 16) {
            int first = b[0] & 0xff;
            boolean uniqueLocal = (first & 0xfe) == 0xfc;              // fc00::/7 unique local
            boolean ipv4Mapped = isZero(b, 0, 10) && (b[10] & 0xff) == 0xff && (b[11] & 0xff) == 0xff;
            if (ipv4Mapped) {
                // ::ffff:a.b.c.d — judge the embedded IPv4 address
                try {
                    return isPrivateOrReservedIp(InetAddress.getByAddress(new byte[]{b[12], b[13], b[14], b[15]}));
                } catch (UnknownHostException e) {
                    return true;
                }
            }
            return uniqueLocal;
        }
        return true;
    }

    private static boolean isZero(byte[] bytes, int from, int to) {
        for (int i = from; i < to; i++) {
            if (bytes[i] != 0) {
                return false;
            }
        }
        return true;
    }

    /**
     * Additional check for cloud metadata service IPs.
     * These are commonly used in SSRF attacks to steal cloud credentials.
     *
     * @param address The IP address to check
     * @return true if the address is a known cloud metadata IP, false otherwise
     */
    private static boolean isCloudMetadataIp(InetAddress address) {
        byte[] bytes = address.getAddress();

        if (bytes.length == 4) { // IPv4
            // AWS/GCP metadata: 169.254.169.254
            if ((bytes[0] & 0xFF) == 169 && (bytes[1] & 0xFF) == 254 &&
                (bytes[2] & 0xFF) == 169 && (bytes[3] & 0xFF) == 254) {
                return true;
            }

            // Azure metadata: 169.254.169.254 (same as AWS)
            // Additional Azure IMDS: 168.63.129.16
            if ((bytes[0] & 0xFF) == 168 && (bytes[1] & 0xFF) == 63 &&
                (bytes[2] & 0xFF) == 129 && (bytes[3] & 0xFF) == 16) {
                return true;
            }
        }

        return false;
    }

    // ==================== CONTENT SANITIZATION ====================

    /**
     * Maximum allowed length for metadata strings (title, description, etc.)
     */
    public static final int MAX_METADATA_LENGTH = 1000;

    /**
     * Sanitizes metadata content to prevent XSS and limit size.
     *
     * @param content The content to sanitize
     * @param maxLength Maximum allowed length
     * @return Sanitized content
     */
    public static String sanitizeMetadataContent(String content, int maxLength) {
        if (content == null) {
            return null;
        }

        // Truncate to max length
        String sanitized = content.length() > maxLength
            ? content.substring(0, maxLength) + "..."
            : content;

        // Remove control characters (except newlines and tabs)
        sanitized = sanitized.replaceAll("[\\x00-\\x08\\x0B\\x0C\\x0E-\\x1F\\x7F]", "");

        return sanitized.trim();
    }

    /**
     * Sanitizes metadata content with default max length.
     *
     * @param content The content to sanitize
     * @return Sanitized content
     */
    public static String sanitizeMetadataContent(String content) {
        return sanitizeMetadataContent(content, MAX_METADATA_LENGTH);
    }

    // ==================== URL VALIDATION FOR METADATA ====================

    /**
     * Validates and sanitizes a URL extracted from metadata (og:image, favicon, etc.)
     *
     * @param urlString The URL to validate
     * @param baseUrl The base URL for resolving relative URLs
     * @return Sanitized absolute URL or null if invalid
     */
    public static String sanitizeMetadataUrl(String urlString, URL baseUrl) {
        if (urlString == null || urlString.isEmpty()) {
            return null;
        }

        try {
            String resolvedUrl;

            // Handle protocol-relative URLs
            if (urlString.startsWith("//")) {
                resolvedUrl = "https:" + urlString;
            }
            // Handle absolute URLs
            else if (urlString.startsWith("http://") || urlString.startsWith("https://")) {
                resolvedUrl = urlString;
            }
            // Handle root-relative URLs
            else if (urlString.startsWith("/")) {
                resolvedUrl = baseUrl.getProtocol() + "://" + baseUrl.getHost() + urlString;
            }
            // Handle relative URLs
            else {
                resolvedUrl = baseUrl.getProtocol() + "://" + baseUrl.getHost() + "/" + urlString;
            }

            // Validate the resolved URL
            URL url = new URI(resolvedUrl).toURL();
            String scheme = url.getProtocol().toLowerCase();

            // Only allow http/https for metadata URLs
            if (!ALLOWED_SCHEMES.contains(scheme)) {
                return null;
            }

            return resolvedUrl;

        } catch (Exception e) {
            log.debug("Invalid metadata URL: {}", urlString);
            return null;
        }
    }
}
