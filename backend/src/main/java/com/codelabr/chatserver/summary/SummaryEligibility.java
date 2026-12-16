package com.codelabr.chatserver.summary;

import com.codelabr.chatserver.repository.RoomSummaryStateRepository;
import com.codelabr.chatserver.service.SettingsService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** Whether summaries are produced at all, and for a given room (the planner, the job and the API share these). */
@Component
@RequiredArgsConstructor
public class SummaryEligibility {

    private final SettingsService settingsService;
    private final LlmClient llmClient;
    private final RoomSummaryStateRepository stateRepository;

    /** The admin switch is on and an LLM is configured. */
    public boolean isFeatureAvailable() {
        return Boolean.TRUE.equals(settingsService.getServerSettings().getSummaryEnabled()) && llmClient.isEnabled();
    }

    /** Summaries are allowed in the room, it is not archived, and a participant wants them for its type. */
    public boolean isRoomSubscribed(Long roomId) {
        return stateRepository.countSubscribed(roomId) > 0;
    }
}
