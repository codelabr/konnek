import { create } from 'zustand';
import { friendApi } from '../api/friendApi';

interface NicknameState {
  // Map of friendId -> nickname
  nicknames: Map<number, string>;

  // Initialize nicknames from friends list
  initializeFromFriends: () => Promise<void>;

  // Set a single nickname
  setNickname: (friendId: number, nickname: string | null) => void;

  // Get nickname for a user (returns undefined if not set)
  getNickname: (friendId: number) => string | undefined;

  // Clear all nicknames (on logout)
  clear: () => void;
}

export const useNicknameStore = create<NicknameState>((set, get) => ({
  nicknames: new Map(),

  initializeFromFriends: async () => {
    try {
      const friends = await friendApi.getFriends();
      const nicknameMap = new Map<number, string>();

      friends.forEach((friend) => {
        if (friend.nickname) {
          // The nickname applies to the friend user, not the friendship owner
          nicknameMap.set(friend.friend.id, friend.nickname);
        }
      });

      set({ nicknames: nicknameMap });
    } catch (error) {
      console.error('Failed to load nicknames:', error);
    }
  },

  setNickname: (friendId, nickname) => {
    set((state) => {
      const newMap = new Map(state.nicknames);
      if (nickname) {
        newMap.set(friendId, nickname);
      } else {
        newMap.delete(friendId);
      }
      return { nicknames: newMap };
    });
  },

  getNickname: (friendId) => {
    return get().nicknames.get(friendId);
  },

  clear: () => {
    set({ nicknames: new Map() });
  },
}));
