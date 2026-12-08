// Dynamic imports for the App-level dialogs, shared by AppModals (React.lazy) and the idle prefetch
export const loadNewChatModal = () => import('./NewChatModal');
export const loadNewGroupModal = () => import('./NewGroupModal');
export const loadFindChannelsModal = () => import('./FindChannelsModal');
export const loadAddFriendModal = () => import('./AddFriendModal');
export const loadRoomInfoModal = () => import('./RoomInfoModal');
export const loadProfileDialog = () => import('./ProfileDialog');
export const loadUserProfileDialog = () => import('./UserProfileDialog');
export const loadSettingsDialog = () => import('./SettingsDialog');

export const appModalLoaders = [
  loadNewChatModal,
  loadNewGroupModal,
  loadFindChannelsModal,
  loadAddFriendModal,
  loadRoomInfoModal,
  loadProfileDialog,
  loadUserProfileDialog,
  loadSettingsDialog,
];
