package com.codelabr.chatserver.security;

import org.junit.jupiter.api.Test;

import java.util.Arrays;
import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Key rotation end to end at the column level: old values stay readable and can be moved to the new key. */
class EncryptedStringConverterTest {

    private static String key(int fill) {
        byte[] raw = new byte[32];
        Arrays.fill(raw, (byte) fill);
        return Base64.getEncoder().encodeToString(raw);
    }

    @Test
    void writesTheActiveKeyIdAndReadsItBack() {
        EncryptedStringConverter converter = new EncryptedStringConverter(new DataEncryptor(key(1)));

        String stored = converter.convertToDatabaseColumn("sip-secret");

        assertThat(stored).startsWith("enc:v2:k1:");
        assertThat(converter.convertToEntityAttribute(stored)).isEqualTo("sip-secret");
        assertThat(converter.needsReencryption(stored)).isFalse();
    }

    @Test
    void afterRotationOldValuesStayReadableAndAreFlaggedForReencryption() {
        String oldValue = new EncryptedStringConverter(new DataEncryptor(key(1))).convertToDatabaseColumn("secret");

        // Rotated: k2 is active, k1 kept as an old (decrypt-only) key
        DataEncryptor rotated = new DataEncryptor(key(2), "k2", "k1:" + key(1), "k1");
        EncryptedStringConverter converter = new EncryptedStringConverter(rotated);

        assertThat(converter.convertToEntityAttribute(oldValue)).isEqualTo("secret");
        assertThat(converter.needsReencryption(oldValue)).isTrue();
        String reencrypted = converter.convertToDatabaseColumn(converter.convertToEntityAttribute(oldValue));
        assertThat(reencrypted).startsWith("enc:v2:k2:");
        assertThat(converter.needsReencryption(reencrypted)).isFalse();
    }

    @Test
    void legacyV1ValuesUseTheLegacyKey() {
        DataEncryptor original = new DataEncryptor(key(1));
        String legacy = "enc:v1:" + Base64.getEncoder().encodeToString(original.encrypt("old".getBytes()));

        DataEncryptor rotated = new DataEncryptor(key(2), "k2", "k1:" + key(1), "k1");
        EncryptedStringConverter converter = new EncryptedStringConverter(rotated);

        assertThat(converter.convertToEntityAttribute(legacy)).isEqualTo("old");
        assertThat(converter.needsReencryption(legacy)).isTrue();
    }

    @Test
    void plaintextFromBeforeEncryptionIsReturnedAndFlagged() {
        EncryptedStringConverter converter = new EncryptedStringConverter(new DataEncryptor(key(1)));

        assertThat(converter.convertToEntityAttribute("plain")).isEqualTo("plain");
        assertThat(converter.needsReencryption("plain")).isTrue();
        assertThat(converter.needsReencryption(null)).isFalse();
    }

    @Test
    void removingAKeyThatStillHasDataFailsLoudly() {
        String stored = new EncryptedStringConverter(new DataEncryptor(key(1))).convertToDatabaseColumn("x");
        EncryptedStringConverter withoutK1 = new EncryptedStringConverter(new DataEncryptor(key(2), "k2", "", "k2"));

        assertThatThrownBy(() -> withoutK1.convertToEntityAttribute(stored))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("k1");
    }

    @Test
    void rejectsBadKeyConfiguration() {
        assertThatThrownBy(() -> new DataEncryptor(key(1), "bad id!", "", "k1"))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> new DataEncryptor(key(1), "k1", "k1:" + key(2), "k1"))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> new DataEncryptor(key(1), "k1", "garbage", "k1"))
                .isInstanceOf(IllegalStateException.class);
    }
}
