import type { AdminRoom } from '../../types';
import { RoomCard } from './RoomCard';

interface RoomGridProps {
  rooms: AdminRoom[];
  onViewRoom?: (roomId: number) => void;
  onManageRoom?: (roomId: number) => void;
}

export function RoomGrid({ rooms, onViewRoom, onManageRoom }: RoomGridProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-6">
      {rooms.map((room) => (
        <RoomCard key={room.id} room={room} onView={onViewRoom} onManage={onManageRoom} />
      ))}
    </div>
  );
}
