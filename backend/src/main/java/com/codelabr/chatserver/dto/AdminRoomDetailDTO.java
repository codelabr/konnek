package com.codelabr.chatserver.dto;

import java.util.List;

/** Admin view of one room: the table row plus its participants. */
public record AdminRoomDetailDTO(AdminRoomDTO room, List<AdminRoomUserDTO> participants) {
}
