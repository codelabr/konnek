import type { MouseEvent as _MouseEvent } from 'react';
import { create } from 'zustand';
import type { User } from '../types';

export type NavTab = 'chat' | 'contacts';
export type ContactsView = 'friends' | 'communities' | 'phone' | 'sent' | 'pending';

// Dialog origin for animation
export interface DialogOrigin {
  x: number;
  y: number;
}

interface UIState {
  isRightPanelOpen: boolean;
  isSearchPanelOpen: boolean;
  isSummaryPanelOpen: boolean;
  showEmojiPicker: boolean;
  showNewChatModal: boolean;
  showNewGroupModal: boolean;
  showFindChannelsModal: boolean;
  showAddFriendModal: boolean;
  showUserProfileModal: boolean;
  showSettingsModal: boolean;
  isMobileMenuOpen: boolean;
  viewProfileUserId: number | null;
  roomInfoModalRoomId: number | null;
  createGroupInitialMembers: User[];
  dialogOrigin: DialogOrigin | null;

  // Initial search queries for "See more" functionality
  addFriendInitialQuery: string;
  friendsInitialQuery: string;

  // Navigation state
  activeNavTab: NavTab;
  contactsView: ContactsView;

  toggleRightPanel: () => void;
  closeRightPanel: () => void;
  openSearchPanel: () => void;
  closeSearchPanel: () => void;
  openSummaryPanel: () => void;
  closeSummaryPanel: () => void;
  setShowEmojiPicker: (show: boolean) => void;
  toggleNewChatModal: (e?: React.MouseEvent) => void;
  toggleNewGroupModal: (e?: React.MouseEvent) => void;
  setShowCreateGroupModal: (show: boolean) => void;
  setCreateGroupInitialMembers: (members: User[]) => void;
  toggleFindChannelsModal: (e?: React.MouseEvent) => void;
  setDialogOrigin: (origin: DialogOrigin | null) => void;
  openModalWithOrigin: (modal: 'newChat' | 'newGroup' | 'findChannels' | 'addFriend' | 'settings' | 'userProfile', e?: React.MouseEvent) => void;
  setShowAddFriendModal: (show: boolean) => void;
  toggleMobileMenu: () => void;
  setMobileMenuOpen: (open: boolean) => void;

  // Navigation actions
  setActiveNavTab: (tab: NavTab) => void;
  setContactsView: (view: ContactsView) => void;
  setShowUserProfileModal: (show: boolean) => void;
  setShowSettingsModal: (show: boolean) => void;
  setViewProfileUserId: (userId: number | null, e?: React.MouseEvent) => void;
  openRoomInfoModal: (roomId: number) => void;
  closeRoomInfoModal: () => void;

  // Initial search query actions
  openAddFriendWithQuery: (query: string, e?: React.MouseEvent) => void;
  openFriendsWithQuery: (query: string) => void;
  clearAddFriendInitialQuery: () => void;
  clearFriendsInitialQuery: () => void;
}

export const useUIStore = create<UIState>((set) => ({
  isRightPanelOpen: false,
  isSearchPanelOpen: false,
  isSummaryPanelOpen: false,
  showEmojiPicker: false,
  showNewChatModal: false,
  showNewGroupModal: false,
  showFindChannelsModal: false,
  showAddFriendModal: false,
  showUserProfileModal: false,
  showSettingsModal: false,
  isMobileMenuOpen: false,
  viewProfileUserId: null,
  roomInfoModalRoomId: null,
  createGroupInitialMembers: [],
  dialogOrigin: null,

  // Initial search queries
  addFriendInitialQuery: '',
  friendsInitialQuery: '',

  // Navigation state
  activeNavTab: 'chat',
  contactsView: 'friends',

  toggleRightPanel: () => set((state) => ({
    isRightPanelOpen: !state.isRightPanelOpen,
    isSummaryPanelOpen: state.isRightPanelOpen ? state.isSummaryPanelOpen : false,
  })),

  closeRightPanel: () => set({ isRightPanelOpen: false }),

  openSearchPanel: () => set({
    isSearchPanelOpen: true,
    isRightPanelOpen: false, // Close right panel when opening search
    isSummaryPanelOpen: false,
  }),

  closeSearchPanel: () => set({ isSearchPanelOpen: false }),

  // Opening one side panel closes the others
  openSummaryPanel: () => set({ isSummaryPanelOpen: true, isSearchPanelOpen: false, isRightPanelOpen: false }),

  closeSummaryPanel: () => set({ isSummaryPanelOpen: false }),

  setShowEmojiPicker: (show) => set({ showEmojiPicker: show }),
  toggleNewChatModal: (e) => set((state) => ({
    showNewChatModal: !state.showNewChatModal,
    dialogOrigin: !state.showNewChatModal && e ? { x: e.clientX, y: e.clientY } : null,
  })),
  toggleNewGroupModal: (e) => set((state) => ({
    showNewGroupModal: !state.showNewGroupModal,
    dialogOrigin: !state.showNewGroupModal && e ? { x: e.clientX, y: e.clientY } : null,
  })),
  setShowCreateGroupModal: (show) => set((state) => ({
    showNewGroupModal: show,
    // Only clear initial members when closing modal, preserve them when opening
    createGroupInitialMembers: show ? state.createGroupInitialMembers : [],
    dialogOrigin: null,
  })),
  setCreateGroupInitialMembers: (members) => set({ createGroupInitialMembers: members }),
  toggleFindChannelsModal: (e) => set((state) => ({
    showFindChannelsModal: !state.showFindChannelsModal,
    dialogOrigin: !state.showFindChannelsModal && e ? { x: e.clientX, y: e.clientY } : null,
  })),
  setDialogOrigin: (origin) => set({ dialogOrigin: origin }),
  openModalWithOrigin: (modal, e) => {
    const origin = e ? { x: e.clientX, y: e.clientY } : null;
    switch (modal) {
      case 'newChat':
        set({ showNewChatModal: true, dialogOrigin: origin });
        break;
      case 'newGroup':
        set({ showNewGroupModal: true, dialogOrigin: origin });
        break;
      case 'findChannels':
        set({ showFindChannelsModal: true, dialogOrigin: origin });
        break;
      case 'addFriend':
        set({ showAddFriendModal: true, dialogOrigin: origin });
        break;
      case 'settings':
        set({ showSettingsModal: true, dialogOrigin: origin });
        break;
      case 'userProfile':
        set({ showUserProfileModal: true, dialogOrigin: origin });
        break;
    }
  },
  toggleMobileMenu: () => set((state) => ({ isMobileMenuOpen: !state.isMobileMenuOpen })),
  setMobileMenuOpen: (open) => set({ isMobileMenuOpen: open }),

  // Navigation actions
  setActiveNavTab: (tab) => set({ activeNavTab: tab }),
  setContactsView: (view) => set({ contactsView: view }),
  setShowUserProfileModal: (show) => set({ showUserProfileModal: show }),
  setShowSettingsModal: (show) => set({ showSettingsModal: show }),
  setShowAddFriendModal: (show) => set({ showAddFriendModal: show }),
  setViewProfileUserId: (userId, e) => set({
    viewProfileUserId: userId,
    dialogOrigin: userId !== null && e ? { x: e.clientX, y: e.clientY } : null,
  }),
  openRoomInfoModal: (roomId) => set({ roomInfoModalRoomId: roomId }),
  closeRoomInfoModal: () => set({ roomInfoModalRoomId: null }),

  // Initial search query actions
  openAddFriendWithQuery: (query, e) => set({
    showAddFriendModal: true,
    addFriendInitialQuery: query,
    dialogOrigin: e ? { x: e.clientX, y: e.clientY } : null,
  }),
  openFriendsWithQuery: (query) => set({
    activeNavTab: 'contacts',
    contactsView: 'friends',
    friendsInitialQuery: query,
  }),
  clearAddFriendInitialQuery: () => set({ addFriendInitialQuery: '' }),
  clearFriendsInitialQuery: () => set({ friendsInitialQuery: '' }),
}));
