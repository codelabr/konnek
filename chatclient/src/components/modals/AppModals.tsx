import { lazy } from 'react';
import { useUIStore } from '../../store/uiStore';
import { MountWhenOpened } from '../common/MountWhenOpened';
import {
  loadAddFriendModal,
  loadFindChannelsModal,
  loadNewChatModal,
  loadNewGroupModal,
  loadProfileDialog,
  loadRoomInfoModal,
  loadSettingsDialog,
  loadUserProfileDialog,
} from './appModalLoaders';

// App-level dialogs are split into lazy chunks; each is mounted the first time it opens
const NewChatModal = lazy(() => loadNewChatModal().then((m) => ({ default: m.NewChatModal })));
const NewGroupModal = lazy(() => loadNewGroupModal().then((m) => ({ default: m.NewGroupModal })));
const FindChannelsModal = lazy(() => loadFindChannelsModal().then((m) => ({ default: m.FindChannelsModal })));
const AddFriendModal = lazy(() => loadAddFriendModal().then((m) => ({ default: m.AddFriendModal })));
const RoomInfoModal = lazy(() => loadRoomInfoModal().then((m) => ({ default: m.RoomInfoModal })));
const ProfileDialog = lazy(() => loadProfileDialog().then((m) => ({ default: m.ProfileDialog })));
const UserProfileDialog = lazy(() => loadUserProfileDialog().then((m) => ({ default: m.UserProfileDialog })));
const SettingsDialog = lazy(() => loadSettingsDialog().then((m) => ({ default: m.SettingsDialog })));

export function AppModals() {
  const showNewChat = useUIStore((s) => s.showNewChatModal);
  const showNewGroup = useUIStore((s) => s.showNewGroupModal);
  const showFindChannels = useUIStore((s) => s.showFindChannelsModal);
  const showAddFriend = useUIStore((s) => s.showAddFriendModal);
  const showRoomInfo = useUIStore((s) => s.roomInfoModalRoomId !== null);
  const showProfile = useUIStore((s) => s.showUserProfileModal);
  const showUserProfile = useUIStore((s) => s.viewProfileUserId !== null);
  const showSettings = useUIStore((s) => s.showSettingsModal);

  return (
    <>
      <MountWhenOpened open={showNewChat}><NewChatModal /></MountWhenOpened>
      <MountWhenOpened open={showNewGroup}><NewGroupModal /></MountWhenOpened>
      <MountWhenOpened open={showFindChannels}><FindChannelsModal /></MountWhenOpened>
      <MountWhenOpened open={showAddFriend}><AddFriendModal /></MountWhenOpened>
      <MountWhenOpened open={showRoomInfo}><RoomInfoModal /></MountWhenOpened>
      <MountWhenOpened open={showProfile}><ProfileDialog /></MountWhenOpened>
      <MountWhenOpened open={showUserProfile}><UserProfileDialog /></MountWhenOpened>
      <MountWhenOpened open={showSettings}><SettingsDialog /></MountWhenOpened>
    </>
  );
}
