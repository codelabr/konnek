package com.codelabr.chatserver.service;

import com.codelabr.chatserver.security.DataEncryptor;
import com.codelabr.chatserver.security.EncryptedStringConverter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Re-encrypts every encrypted column with the active data key (after a key rotation, or to encrypt values written
 * before column encryption existed). Works on raw column values in chunks, so it does not depend on JPA dirty
 * checking (the decrypted value does not change, only its ciphertext).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class KeyRotationService {

    private static final int CHUNK_SIZE = 200;
    private static final int MAX_CHUNKS = 10_000;

    /** Tables/columns that hold EncryptedStringConverter values. Keep in sync with @Convert usages. */
    private static final List<EncryptedColumn> ENCRYPTED_COLUMNS = List.of(
            new EncryptedColumn("user_service_codes", "id", "sip_password"));

    private record EncryptedColumn(String table, String idColumn, String column) {
    }

    private final JdbcTemplate jdbcTemplate;
    private final EncryptedStringConverter converter;
    private final DataEncryptor dataEncryptor;

    /** Returns rows re-encrypted per table.column. */
    @Transactional
    public Map<String, Integer> reencryptAll() {
        Map<String, Integer> result = new LinkedHashMap<>();
        String current = "enc:v2:" + dataEncryptor.activeKeyId() + ":%";
        for (EncryptedColumn target : ENCRYPTED_COLUMNS) {
            int updated = 0;
            long lastId = 0;
            for (int chunk = 0; chunk < MAX_CHUNKS; chunk++) {
                // Table/column names are constants above, never user input
                List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                        "SELECT " + target.idColumn() + " AS id, " + target.column() + " AS value FROM "
                                + target.table() + " WHERE " + target.idColumn() + " > ? AND " + target.column()
                                + " IS NOT NULL AND " + target.column() + " NOT LIKE ? ORDER BY "
                                + target.idColumn() + " LIMIT " + CHUNK_SIZE,
                        lastId, current);
                for (Map<String, Object> row : rows) {
                    lastId = ((Number) row.get("id")).longValue();
                    String stored = (String) row.get("value");
                    if (!converter.needsReencryption(stored)) {
                        continue;
                    }
                    String reencrypted = converter.convertToDatabaseColumn(converter.convertToEntityAttribute(stored));
                    updated += jdbcTemplate.update("UPDATE " + target.table() + " SET " + target.column()
                            + " = ? WHERE " + target.idColumn() + " = ?", reencrypted, lastId);
                }
                if (rows.size() < CHUNK_SIZE) {
                    break;
                }
            }
            result.put(target.table() + "." + target.column(), updated);
        }
        log.info("[KeyRotation] Re-encrypted with key '{}': {}", dataEncryptor.activeKeyId(), result);
        return result;
    }
}
