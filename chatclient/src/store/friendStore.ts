import { create } from 'zustand';
import type { Friend } from '../types/friend';

export type FriendshipStatus = 'NONE' | 'ACCEPTED' | 'PENDING_SENT' | 'PENDING_RECEIVED' | 'BLOCKED';

export interface FriendshipInfo {
  status: FriendshipStatus;
  friendship?: Friend;
}

interface FriendState {
  friends: Friend[];
  pendingRequests: Friend[];
  sentRequests: Friend[];
  blockedUsers: Friend[];

  setFriends: (friends: Friend[]) => void;
  setPendingRequests: (requests: Friend[]) => void;
  setSentRequests: (requests: Friend[]) => void;
  setBlockedUsers: (blocked: Friend[]) => void;

  addFriend: (friend: Friend) => void;
  removeFriend: (friendshipId: number) => void;
  removeFriendByUserId: (otherUserId: number) => void;
  updateFriend: (friendshipId: number, updates: Partial<Friend>) => void;

  addPendingRequest: (request: Friend) => void;
  removePendingRequest: (friendshipId: number) => void;

  addSentRequest: (request: Friend) => void;
  removeSentRequest: (friendshipId: number) => void;

  addBlockedUser: (blocked: Friend) => void;
  removeBlockedUser: (userId: number) => void;

  // Helper to get friendship status with a specific user
  getFriendshipStatus: (userId: number, currentUserId: number) => FriendshipInfo;
}

export const useFriendStore = create<FriendState>((set, get) => ({
  friends: [],
  pendingRequests: [],
  sentRequests: [],
  blockedUsers: [],

  setFriends: (friends) => set({ friends }),
  setPendingRequests: (requests) => set({ pendingRequests: requests }),
  setSentRequests: (requests) => set({ sentRequests: requests }),
  setBlockedUsers: (blocked) => set({ blockedUsers: blocked }),

  addFriend: (friend) => set((state) => {
    // Filter out any existing friendship with the same pair of users (either direction)
    const newFriendUserIds = [friend.user.id, friend.friend.id];
    const filtered = state.friends.filter((f) => {
      const existingUserIds = [f.user.id, f.friend.id];
      // Keep if it's a different pair of users
      const isSamePair = newFriendUserIds.includes(existingUserIds[0]) &&
                         newFriendUserIds.includes(existingUserIds[1]);
      return !isSamePair;
    });

    return { friends: [...filtered, friend] };
  }),

  removeFriend: (friendshipId) => set((state) => ({
    friends: state.friends.filter((f) => f.id !== friendshipId),
  })),

  // Remove any friendship record where `otherUserId` appears as either user
  // or friend. Used for real-time FRIEND_REMOVED events, since the other
  // user's local record ID may differ from the broadcast's friendship ID
  // (two Friend rows can exist per pair when nicknames are set).
  removeFriendByUserId: (otherUserId) => set((state) => ({
    friends: state.friends.filter(
      (f) => f.user.id !== otherUserId && f.friend.id !== otherUserId,
    ),
  })),

  updateFriend: (friendshipId, updates) => set((state) => ({
    friends: state.friends.map((f) =>
      f.id === friendshipId ? { ...f, ...updates } : f
    ),
  })),

  addPendingRequest: (request) => set((state) => ({
    pendingRequests: [...state.pendingRequests.filter((r) => r.id !== request.id), request],
  })),

  removePendingRequest: (friendshipId) => set((state) => ({
    pendingRequests: state.pendingRequests.filter((r) => r.id !== friendshipId),
  })),

  addSentRequest: (request) => set((state) => ({
    sentRequests: [...state.sentRequests.filter((r) => r.id !== request.id), request],
  })),

  removeSentRequest: (friendshipId) => set((state) => ({
    sentRequests: state.sentRequests.filter((r) => r.id !== friendshipId),
  })),

  addBlockedUser: (blocked) => set((state) => ({
    blockedUsers: [...state.blockedUsers.filter((b) => b.id !== blocked.id), blocked],
  })),

  removeBlockedUser: (userId) => set((state) => ({
    blockedUsers: state.blockedUsers.filter((b) => b.friend.id !== userId),
  })),

  getFriendshipStatus: (userId: number, _currentUserId: number): FriendshipInfo => {
    const state = get();

    // Check if blocked
    const blocked = state.blockedUsers.find(
      (b) => b.friend.id === userId || b.user.id === userId
    );
    if (blocked) {
      return { status: 'BLOCKED', friendship: blocked };
    }

    // Check if friends
    const friend = state.friends.find(
      (f) => f.friend.id === userId || f.user.id === userId
    );
    if (friend) {
      return { status: 'ACCEPTED', friendship: friend };
    }

    // Check if pending (received)
    const pendingReceived = state.pendingRequests.find(
      (r) => r.user.id === userId
    );
    if (pendingReceived) {
      return { status: 'PENDING_RECEIVED', friendship: pendingReceived };
    }

    // Check if pending (sent)
    const pendingSent = state.sentRequests.find(
      (r) => r.friend.id === userId
    );
    if (pendingSent) {
      return { status: 'PENDING_SENT', friendship: pendingSent };
    }

    return { status: 'NONE' };
  },
}));
