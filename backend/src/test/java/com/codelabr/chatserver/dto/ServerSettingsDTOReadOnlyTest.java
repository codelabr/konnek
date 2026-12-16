package com.codelabr.chatserver.dto;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;

/** Values the server reports but never takes from an update. */
class ServerSettingsDTOReadOnlyTest {

    private final JsonMapper mapper = new JsonMapper();

    @Test
    void llmConfiguredIsWrittenButNeverRead() {
        ServerSettingsDTO read = mapper.readValue("{\"llmConfigured\":true,\"uploadSizeCapMB\":5}",
                ServerSettingsDTO.class);
        assertThat(read.getLlmConfigured()).isNull();
        assertThat(read.getUploadSizeCapMB()).isNull();

        String written = mapper.writeValueAsString(ServerSettingsDTO.builder().llmConfigured(false).build());
        assertThat(written).contains("\"llmConfigured\":false");
    }
}
