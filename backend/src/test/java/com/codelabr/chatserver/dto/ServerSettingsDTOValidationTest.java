package com.codelabr.chatserver.dto;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.util.Set;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;

class ServerSettingsDTOValidationTest {

    private static ValidatorFactory factory;
    private static Validator validator;

    @BeforeAll
    static void setUp() {
        factory = Validation.buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @AfterAll
    static void tearDown() {
        factory.close();
    }

    private static ServerSettingsDTO.ServerSettingsDTOBuilder valid() {
        return ServerSettingsDTO.builder()
                .serverName("Konnek")
                .maxFileUploadSizeMB(100L)
                .maxMessageLength(5000)
                .maxRoomMembers(1000)
                .maxRoomsPerUser(100)
                .messageRetentionDays(0)
                .messageEditTimeLimitMinutes(60)
                .messageWithdrawTimeLimitMinutes(60)
                .autoArchiveInactiveRooms(false)
                .inactiveThresholdDays(90);
    }

    private static Set<String> invalidFields(ServerSettingsDTO dto) {
        return validator.validate(dto).stream()
                .map(ConstraintViolation::getPropertyPath)
                .map(Object::toString)
                .collect(Collectors.toSet());
    }

    @Test
    void acceptsValidSettingsAndAnEmptyRetention() {
        assertThat(invalidFields(valid().build())).isEmpty();
        assertThat(invalidFields(valid().messageRetentionDays(null).build())).isEmpty();
    }

    @Test
    void rejectsMissingAndOutOfRangeValues() {
        ServerSettingsDTO dto = valid()
                .serverName(" ")
                .maxFileUploadSizeMB(0L)
                .maxMessageLength(null)
                .maxRoomMembers(1)
                .messageRetentionDays(-1)
                .messageEditTimeLimitMinutes(0)
                .inactiveThresholdDays(0)
                .autoArchiveInactiveRooms(null)
                .build();

        assertThat(invalidFields(dto)).containsExactlyInAnyOrder(
                "serverName", "maxFileUploadSizeMB", "maxMessageLength", "maxRoomMembers", "messageRetentionDays",
                "messageEditTimeLimitMinutes", "inactiveThresholdDays", "autoArchiveInactiveRooms");
    }

    @Test
    void rejectsValuesAboveTheirMaximum() {
        ServerSettingsDTO dto = valid()
                .maxFileUploadSizeMB(1025L)
                .messageRetentionDays(ServerSettingsDTO.MAX_RETENTION_DAYS + 1)
                .messageWithdrawTimeLimitMinutes(10081)
                .build();

        assertThat(invalidFields(dto)).containsExactlyInAnyOrder(
                "maxFileUploadSizeMB", "messageRetentionDays", "messageWithdrawTimeLimitMinutes");
    }

    @Test
    void summarySettingsAreOptionalSoOlderClientsCanStillSave() {
        assertThat(invalidFields(valid().build())).isEmpty();
    }

    @Test
    void acceptsSummarySettingsInRange() {
        ServerSettingsDTO dto = valid()
                .summaryEnabled(true)
                .summaryIntervalMinutes(5)
                .summaryMinNewMessages(1)
                .summaryManualMinNewMessages(1000)
                .summaryMaxMessagesPerSegment(20)
                .summaryMaxRoomsPerRun(1000)
                .summaryLanguage("vi")
                .summaryManualPerHour(0)
                .summaryManualPerDay(100)
                .summaryRoomCooldownMinutes(0)
                .summaryMaxQueuedManual(500)
                .summaryRetentionDays(3650)
                .build();

        assertThat(invalidFields(dto)).isEmpty();
    }

    @Test
    void rejectsSummarySettingsOutOfRangeAndUnsupportedLanguages() {
        ServerSettingsDTO dto = valid()
                .summaryIntervalMinutes(4)
                .summaryMinNewMessages(0)
                .summaryManualMinNewMessages(1001)
                .summaryMaxMessagesPerSegment(19)
                .summaryMaxRoomsPerRun(0)
                .summaryLanguage("fr")
                .summaryManualPerHour(-1)
                .summaryManualPerDay(101)
                .summaryRoomCooldownMinutes(121)
                .summaryMaxQueuedManual(0)
                .summaryRetentionDays(0)
                .build();

        assertThat(invalidFields(dto)).containsExactlyInAnyOrder(
                "summaryIntervalMinutes", "summaryMinNewMessages", "summaryManualMinNewMessages",
                "summaryMaxMessagesPerSegment", "summaryMaxRoomsPerRun", "summaryLanguageSupported",
                "summaryManualPerHour", "summaryManualPerDay", "summaryRoomCooldownMinutes",
                "summaryMaxQueuedManual", "summaryRetentionDays");
    }
}
