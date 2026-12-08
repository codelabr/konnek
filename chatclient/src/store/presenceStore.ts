import { create } from 'zustand';

type UserStatus = 'ONLINE' | 'OFFLINE' | 'AWAY';

interface PresenceState {
  userStatuses: Map<number, UserStatus>;
  setUserStatus: (userId: number, status: UserStatus) => void;
  setBatchUserStatuses: (statuses: Map<number, UserStatus>) => void;
  getUserStatus: (userId: number) => UserStatus;
  clearPresence: () => void;
}

export const usePresenceStore = create<PresenceState>((set, get) => ({
  userStatuses: new Map(),

  setUserStatus: (userId: number, status: UserStatus) => {
    set((state) => {
      const newStatuses = new Map(state.userStatuses);
      newStatuses.set(userId, status);
      return { userStatuses: newStatuses };
    });
  },

  /**
   * Set multiple user statuses at once (for initial batch loading).
   * Merges with existing statuses.
   */
  setBatchUserStatuses: (statuses: Map<number, UserStatus>) => {
    set((state) => {
      const newStatuses = new Map(state.userStatuses);
      statuses.forEach((status, userId) => {
        newStatuses.set(userId, status);
      });
      return { userStatuses: newStatuses };
    });
  },

  getUserStatus: (userId: number) => {
    return get().userStatuses.get(userId) || 'OFFLINE';
  },

  clearPresence: () => {
    set({ userStatuses: new Map() });
  },
}));
