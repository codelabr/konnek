import { useNicknameStore } from '../store/nicknameStore';

/**
 * Hook to get the display name for a user, with nickname support.
 * Returns the nickname if set, otherwise the fallback name.
 *
 * @param userId - The user ID to get the display name for
 * @param fallbackName - The default display name to use if no nickname is set
 * @returns The nickname if set, otherwise the fallback name
 */
export function useDisplayName(userId: number | undefined, fallbackName: string): string {
  const nickname = useNicknameStore((state) =>
    userId ? state.nicknames.get(userId) : undefined
  );

  return nickname || fallbackName;
}
