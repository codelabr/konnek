package com.codelabr.chatserver.security;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * AES-256-GCM authenticated encryption with versioned keys. Output is {@code iv || ciphertext+tag}; callers store
 * the key id next to it ({@code enc:v2:{keyId}:...}, cookie {@code v2.{keyId}....}) so keys can be rotated.
 *
 * <ul>
 *   <li>{@code DATA_ENCRYPTION_KEY} + {@code DATA_ENCRYPTION_KEY_ID}: the active key, used for all new
 *       encryption (base64 of 32 random bytes, e.g. {@code openssl rand -base64 32}).</li>
 *   <li>{@code DATA_ENCRYPTION_OLD_KEYS}: {@code id:base64,id:base64} keys that can still decrypt.</li>
 *   <li>Values in the key-less v1 format ({@code enc:v1:}, cookie {@code v1.}) are decrypted with the key
 *       named by {@code DATA_ENCRYPTION_LEGACY_KEY_ID} (default {@code k1}, the default active id).</li>
 * </ul>
 * Rotation: move the current key into OLD_KEYS under its id, set a new key and id, restart, call
 * {@code POST /api/admin/security/reencrypt}, then remove the old key. Losing a key that still has data makes
 * that data unreadable, so keep keys with the other production secrets.
 */
@Component
public class DataEncryptor {

    private static final String TRANSFORMATION = "AES/GCM/NoPadding";
    private static final int IV_BYTES = 12;
    private static final int TAG_BITS = 128;
    private static final int KEY_BYTES = 32;
    private static final Pattern KEY_ID = Pattern.compile("[A-Za-z0-9_-]{1,32}");

    private final Map<String, SecretKey> keys = new HashMap<>();
    private final String activeKeyId;
    private final String legacyKeyId;
    private final SecureRandom random = new SecureRandom();

    /** Single-key setup (tests, simple deployments): the key's id is {@code k1}. */
    public DataEncryptor(String base64Key) {
        this(base64Key, "k1", "", "k1");
    }

    @Autowired
    public DataEncryptor(@Value("${app.security.data-encryption-key:}") String base64Key,
                         @Value("${app.security.data-encryption-key-id:k1}") String activeKeyId,
                         @Value("${app.security.data-encryption-old-keys:}") String oldKeys,
                         @Value("${app.security.data-encryption-legacy-key-id:k1}") String legacyKeyId) {
        if (base64Key == null || base64Key.isBlank()) {
            throw new IllegalStateException(
                    "DATA_ENCRYPTION_KEY is not set (base64 of 32 random bytes, e.g. `openssl rand -base64 32`)");
        }
        this.activeKeyId = requireKeyId(activeKeyId);
        this.legacyKeyId = requireKeyId(legacyKeyId);
        keys.put(this.activeKeyId, toKey(base64Key, "DATA_ENCRYPTION_KEY"));
        if (oldKeys != null && !oldKeys.isBlank()) {
            for (String entry : oldKeys.split(",")) {
                String[] parts = entry.trim().split(":", 2);
                if (parts.length != 2) {
                    throw new IllegalStateException("DATA_ENCRYPTION_OLD_KEYS entries must look like id:base64key");
                }
                String id = requireKeyId(parts[0]);
                if (keys.containsKey(id)) {
                    throw new IllegalStateException("Duplicate data encryption key id: " + id);
                }
                keys.put(id, toKey(parts[1], "DATA_ENCRYPTION_OLD_KEYS[" + id + "]"));
            }
        }
    }

    public String activeKeyId() {
        return activeKeyId;
    }

    /** Key id that {@code v1} values (written before key ids) were encrypted with. */
    public String legacyKeyId() {
        return legacyKeyId;
    }

    /** Encrypts with the active key; store {@link #activeKeyId()} alongside the result. */
    public byte[] encrypt(byte[] plaintext) {
        try {
            byte[] iv = new byte[IV_BYTES];
            random.nextBytes(iv);
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.ENCRYPT_MODE, keys.get(activeKeyId), new GCMParameterSpec(TAG_BITS, iv));
            byte[] ciphertext = cipher.doFinal(plaintext);
            return ByteBuffer.allocate(iv.length + ciphertext.length).put(iv).put(ciphertext).array();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Failed to encrypt value", e);
        }
    }

    /** Decrypts a value in the key-less v1 format with the key named by DATA_ENCRYPTION_LEGACY_KEY_ID. */
    public byte[] decrypt(byte[] data) {
        return decrypt(legacyKeyId, data);
    }

    /** @throws IllegalStateException if the key is unknown, or the data was tampered with or uses another key */
    public byte[] decrypt(String keyId, byte[] data) {
        SecretKey key = keys.get(keyId);
        if (key == null) {
            throw new IllegalStateException("Unknown data encryption key id '" + keyId
                    + "' (add it to DATA_ENCRYPTION_OLD_KEYS)");
        }
        if (data == null || data.length <= IV_BYTES) {
            throw new IllegalStateException("Encrypted value is too short");
        }
        try {
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, data, 0, IV_BYTES));
            return cipher.doFinal(data, IV_BYTES, data.length - IV_BYTES);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Failed to decrypt value (tampered, or wrong key for id " + keyId + ")", e);
        }
    }

    private static String requireKeyId(String id) {
        String trimmed = id == null ? "" : id.trim();
        if (!KEY_ID.matcher(trimmed).matches()) {
            throw new IllegalStateException("Invalid data encryption key id '" + id + "' (letters, digits, - and _)");
        }
        return trimmed;
    }

    private static SecretKey toKey(String base64Key, String name) {
        byte[] raw = Base64.getDecoder().decode(base64Key.trim());
        if (raw.length != KEY_BYTES) {
            throw new IllegalStateException(name + " must decode to exactly 32 bytes (AES-256)");
        }
        return new SecretKeySpec(raw, "AES");
    }
}
