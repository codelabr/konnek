package com.codelabr.chatserver.security;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.util.Base64;

/**
 * Encrypts sensitive string columns (SIP passwords) at rest with {@link DataEncryptor} (AES-256-GCM).
 *
 * Stored format: {@code enc:v2:<keyId>:<base64(iv || ciphertext+tag)>}. Values in the key-less
 * {@code enc:v1:} format are decrypted with the key configured as the legacy key id; values without a prefix
 * are plaintext, returned as-is and encrypted on their next save.
 */
@Component
@Converter
@RequiredArgsConstructor
public class EncryptedStringConverter implements AttributeConverter<String, String> {

    // enc:v1:<base64> = key-less format (DATA_ENCRYPTION_LEGACY_KEY_ID); enc:v2:<keyId>:<base64> = versioned key
    private static final String PREFIX = "enc:v1:";
    private static final String V2_PREFIX = "enc:v2:";

    private final DataEncryptor dataEncryptor;

    @Override
    public String convertToDatabaseColumn(String plaintext) {
        if (plaintext == null) {
            return null;
        }
        byte[] encrypted = dataEncryptor.encrypt(plaintext.getBytes(StandardCharsets.UTF_8));
        return V2_PREFIX + dataEncryptor.activeKeyId() + ":" + Base64.getEncoder().encodeToString(encrypted);
    }

    @Override
    public String convertToEntityAttribute(String stored) {
        if (stored == null) {
            return null;
        }
        if (stored.startsWith(V2_PREFIX)) {
            String rest = stored.substring(V2_PREFIX.length());
            int colon = rest.indexOf(':');
            if (colon <= 0) {
                throw new IllegalStateException("Malformed encrypted value");
            }
            byte[] data = Base64.getDecoder().decode(rest.substring(colon + 1));
            return new String(dataEncryptor.decrypt(rest.substring(0, colon), data), StandardCharsets.UTF_8);
        }
        if (stored.startsWith(PREFIX)) {
            byte[] data = Base64.getDecoder().decode(stored.substring(PREFIX.length()));
            return new String(dataEncryptor.decrypt(data), StandardCharsets.UTF_8);
        }
        // Plaintext written before column encryption existed; re-encrypted by the key rotation job
        return stored;
    }

    /** True unless the stored value is already encrypted with the active key (null needs nothing). */
    public boolean needsReencryption(String stored) {
        return stored != null && !stored.startsWith(V2_PREFIX + dataEncryptor.activeKeyId() + ":");
    }
}
