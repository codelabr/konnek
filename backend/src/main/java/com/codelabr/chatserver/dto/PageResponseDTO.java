package com.codelabr.chatserver.dto;

import org.springframework.data.domain.Page;

import java.util.List;
import java.util.function.Function;

/** Offset-paginated list for admin tables (chat history uses CursorPageResponse instead). */
public record PageResponseDTO<T>(List<T> items, long total, int page, int size, boolean hasMore) {

    public static <E, T> PageResponseDTO<T> of(Page<E> page, Function<E, T> mapper) {
        return new PageResponseDTO<>(
                page.getContent().stream().map(mapper).toList(),
                page.getTotalElements(),
                page.getNumber(),
                page.getSize(),
                page.hasNext());
    }
}
