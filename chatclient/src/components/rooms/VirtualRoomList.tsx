import { useMemo, type ReactNode } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { Room, RoomType } from '../../types';
import { RoomListItem } from './RoomListItem';

export interface RoomListGroup {
  type: RoomType;
  label: string;
  icon: ReactNode;
  rooms: Room[];
  isCollapsed: boolean;
  onToggle: () => void;
}

interface VirtualRoomListProps {
  groups: RoomListGroup[];
  activeRoomId: number | null;
  onRoomClick: (roomId: number) => void;
  currentUserId?: number;
  /** The scrolling ancestor (kept in state by the parent via a callback ref) */
  scrollElement: HTMLElement | null;
  /** Distance in px between the top of the scroll element's content and the top of this list */
  scrollMargin?: number;
}

type Row =
  | { kind: 'header'; group: RoomListGroup }
  | { kind: 'room'; room: Room };

// Header: py-2 + 16px line. Room: pt-1 gap + py-3 + 48px avatar. Real sizes are measured.
const HEADER_ESTIMATE_PX = 36;
const ROOM_ESTIMATE_PX = 76;
const OVERSCAN_ROWS = 8;

function RoomGroupHeader({ group }: { group: RoomListGroup }) {
  return (
    <button
      onClick={group.onToggle}
      className="mx-2 px-2 py-2 w-[calc(100%-1rem)] flex items-center gap-2 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
    >
      <div className="flex-shrink-0">
        {group.isCollapsed ? (
          <ChevronRight className="w-4 h-4 text-gray-500" />
        ) : (
          <ChevronDown className="w-4 h-4 text-gray-500" />
        )}
      </div>
      {group.icon}
      <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
        {group.label}
      </span>
      <span className="text-xs text-gray-400">({group.rooms.length})</span>
    </button>
  );
}

/**
 * Room list grouped by type (Direct / Group / Channel), flattened into one virtualized list of
 * header + room rows so only the visible rooms are mounted.
 */
export function VirtualRoomList({
  groups,
  activeRoomId,
  onRoomClick,
  currentUserId,
  scrollElement,
  scrollMargin = 0,
}: VirtualRoomListProps) {
  const rows = useMemo(() => {
    const result: Row[] = [];
    for (const group of groups) {
      if (group.rooms.length === 0) continue;
      result.push({ kind: 'header', group });
      if (!group.isCollapsed) {
        for (const room of group.rooms) {
          result.push({ kind: 'room', room });
        }
      }
    }
    return result;
  }, [groups]);

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollElement,
    estimateSize: (index) => (rows[index]?.kind === 'header' ? HEADER_ESTIMATE_PX : ROOM_ESTIMATE_PX),
    getItemKey: (index) => {
      const row = rows[index];
      if (!row) return index;
      return row.kind === 'header' ? `header-${row.group.type}` : `room-${row.room.id}`;
    },
    overscan: OVERSCAN_ROWS,
    scrollMargin,
  });

  const virtualItems = virtualizer.getVirtualItems();

  return (
    <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
      {virtualItems.map((item) => {
        const row = rows[item.index];
        if (!row) return null;
        return (
          <div
            key={item.key}
            data-index={item.index}
            ref={virtualizer.measureElement}
            className="absolute top-0 left-0 w-full"
            style={{ transform: `translateY(${item.start - scrollMargin}px)` }}
          >
            {row.kind === 'header' ? (
              <RoomGroupHeader group={row.group} />
            ) : (
              <div className="pt-1">
                <RoomListItem
                  room={row.room}
                  isActive={row.room.id === activeRoomId}
                  onClick={() => onRoomClick(row.room.id)}
                  currentUserId={currentUserId}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
