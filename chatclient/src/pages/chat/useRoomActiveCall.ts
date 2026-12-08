import { useEffect, useCallback, useRef, useState } from 'react';
import { useGroupCallStore } from '../../store/groupCallStore';
import type { GroupCall } from '../../types/groupCall';
import type { Room } from '../../types';

/** Ongoing group call of the open group room, for the "join call" banner. */
export function useRoomActiveCall(activeRoom: Room | undefined) {
  // Group call state for active call banner
  // Tagged with the room it was fetched for, so a late response never shows in another room
  const [fetchedRoomCall, setFetchedRoomCall] = useState<{ roomId: number; call: GroupCall | null } | null>(null);
  const getActiveCallForRoom = useGroupCallStore((state) => state.getActiveCallForRoom);
  const joinGroupCall = useGroupCallStore((state) => state.joinGroupCall);
  const lastEndedCallId = useGroupCallStore((state) => state.lastEndedCallId);
  const incomingCall = useGroupCallStore((state) => state.incomingCall);
  const prevIncomingCallRef = useRef<number | null>(null);

  // Active call banner: only for the current group room, hidden as soon as that call ends
  const roomActiveCall =
    activeRoom?.type === 'GROUP' &&
    fetchedRoomCall?.roomId === activeRoom.id &&
    fetchedRoomCall.call?.id !== lastEndedCallId
      ? fetchedRoomCall.call
      : null;

  // Fetch active call for current room (for group rooms)
  useEffect(() => {
    if (!activeRoom || activeRoom.type !== 'GROUP') return;

    const roomId = activeRoom.id;
    getActiveCallForRoom(roomId).then((call) => {
      setFetchedRoomCall({ roomId, call });
    });
  }, [activeRoom, getActiveCallForRoom]);

  // Refresh roomActiveCall when incoming call changes (e.g., after decline)
  useEffect(() => {
    const prevCallId = prevIncomingCallRef.current;
    const currentCallId = incomingCall?.callId ?? null;

    // If incoming call was cleared (declined/dismissed), refresh room active call
    if (prevCallId !== null && currentCallId === null && activeRoom?.type === 'GROUP') {
      const roomId = activeRoom.id;
      getActiveCallForRoom(roomId).then((call) => {
        setFetchedRoomCall({ roomId, call });
      });
    }

    prevIncomingCallRef.current = currentCallId;
  }, [incomingCall, activeRoom, getActiveCallForRoom]);

  // Handle joining group call from banner
  const handleJoinGroupCall = useCallback(() => {
    if (roomActiveCall) {
      joinGroupCall(roomActiveCall.id);
    }
  }, [roomActiveCall, joinGroupCall]);

  return { roomActiveCall, handleJoinGroupCall };
}
