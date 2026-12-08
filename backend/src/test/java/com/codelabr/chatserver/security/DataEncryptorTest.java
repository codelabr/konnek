package com.codelabr.chatserver.security;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class DataEncryptorTest {

    private static String key(int fill) {
        byte[] raw = new byte[32];
        java.util.Arrays.fill(raw, (byte) fill);
        return Base64.getEncoder().encodeToString(raw);
    }

    private final DataEncryptor encryptor = new DataEncryptor(key(1));

    @Test
    void roundTripsAndUsesAFreshIvEveryTime() {
        byte[] plaintext = "sip-secret".getBytes(StandardCharsets.UTF_8);

        byte[] first = encryptor.encrypt(plaintext);
        byte[] second = encryptor.encrypt(plaintext);

        assertThat(first).isNotEqualTo(second);
        assertThat(encryptor.decrypt(first)).isEqualTo(plaintext);
        assertThat(encryptor.decrypt(second)).isEqualTo(plaintext);
    }

    @Test
    void rejectsTamperedData() {
        byte[] encrypted = encryptor.encrypt("value".getBytes(StandardCharsets.UTF_8));
        encrypted[encrypted.length - 1] ^= 1;

        assertThatThrownBy(() -> encryptor.decrypt(encrypted)).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void rejectsDataEncryptedWithAnotherKey() {
        byte[] encrypted = new DataEncryptor(key(2)).encrypt("value".getBytes(StandardCharsets.UTF_8));

        assertThatThrownBy(() -> encryptor.decrypt(encrypted)).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void refusesToStartWithoutAValidKey() {
        assertThatThrownBy(() -> new DataEncryptor("")).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> new DataEncryptor(Base64.getEncoder().encodeToString(new byte[16])))
                .isInstanceOf(IllegalStateException.class);
    }
}
