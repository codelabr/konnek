import { useMemo } from 'react';
import { useGroupCallStore } from '../../store/groupCallStore';
import { useNicknameStore } from '../../store/nicknameStore';
import { useAuthStore } from '../../store/authStore';

interface ParticipantInfo {
  name: string;
  identity: string;
}

interface FloatingReactionsProps {
  /** Live participant map from useLiveKit — always up to date */
  liveParticipants?: Map<string, ParticipantInfo>;
}

/**
 * Renders animated floating emoji reactions with sender names.
 * Name resolution priority: nickname → live participant name → call participant name → "Unknown"
 */
export function FloatingReactions({ liveParticipants }: FloatingReactionsProps) {
  const reactions = useGroupCallStore((s) => s.floatingReactions);
  const callParticipants = useGroupCallStore((s) => s.activeCall?.participants);
  const currentUser = useAuthStore((s) => s.user);
  const getNickname = useNicknameStore((s) => s.getNickname);

  const resolveName = useMemo(() => {
    // Static lookup from activeCall.participants (backend snapshot)
    const callNames = new Map<string, string>();
    if (callParticipants) {
      for (const p of callParticipants) {
        if (p.user) {
          callNames.set(
            String(p.user.id),
            p.user.displayName || p.user.username || '',
          );
        }
      }
    }

    return (identity: string): string => {
      const userId = Number(identity);

      // Local user
      if (Number.isFinite(userId) && currentUser && userId === currentUser.id) {
        return currentUser.displayName || currentUser.username || 'You';
      }

      // 1st: Nickname (alias) from nickname store
      if (Number.isFinite(userId)) {
        const nickname = getNickname(userId);
        if (nickname) return nickname;
      }

      // 2nd: Live participant name from LiveKit (always up to date)
      if (liveParticipants) {
        const live = liveParticipants.get(identity);
        if (live?.name) return live.name;
      }

      // 3rd: Call participant name from backend snapshot
      const callName = callNames.get(identity);
      if (callName) return callName;

      return 'Unknown';
    };
  }, [currentUser, callParticipants, liveParticipants, getNickname]);

  if (reactions.length === 0) return null;

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden z-30">
      {reactions.map((r) => {
        const offsetX = ((hashCode(r.id) % 100) - 50);
        const name = resolveName(r.identity);
        return (
          <div
            key={r.id}
            className="absolute animate-reaction-float flex items-center gap-1.5
                       bg-black/50 backdrop-blur-sm rounded-full px-3 py-1.5"
            style={{
              left: `calc(50% + ${offsetX}px)`,
              bottom: '15%',
            }}
          >
            <span className="text-3xl leading-none">{r.emoji}</span>
            <span className="text-white text-sm font-semibold max-w-[100px] truncate">
              {name}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function hashCode(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0;
  }
  return hash;
}
