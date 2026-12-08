package com.codelabr.chatserver.dto;

import java.util.Map;

/** Redis cache keys removed per key pattern, and their total. */
public record CacheClearResultDTO(long keysRemoved, Map<String, Long> keysRemovedByPattern) {
}
