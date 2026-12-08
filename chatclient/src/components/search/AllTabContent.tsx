import { useTranslation } from 'react-i18next';
import { Users, MessageSquare, File, ChevronRight, Loader2 } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { useSearchStore } from '../../store/searchStore';
import { useChatStore } from '../../store/chatStore';
import { useUIStore } from '../../store/uiStore';
import { roomApi } from '../../api/roomApi';
import { mentionsToPlainText } from '../../utils/mentions';
import { sanitizeHighlightHtml } from '../../utils/sanitize';
import type { ContactSearchItem, MessageSearchItem, FileSearchItem } from '../../types';

export function AllTabContent() {
  const { t } = useTranslation();
  const results = useSearchStore((state) => state.results);
  const isLoading = useSearchStore((state) => state.isLoading);
  const setActiveTab = useSearchStore((state) => state.setActiveTab);

  const rooms = useChatStore((state) => state.rooms);
  const setActiveRoom = useChatStore((state) => state.setActiveRoom);
  const addRoom = useChatStore((state) => state.addRoom);
  const setActiveNavTab = useUIStore((state) => state.setActiveNavTab);
  const setViewProfileUserId = useUIStore((state) => state.setViewProfileUserId);
  const openModalWithOrigin = useUIStore((state) => state.openModalWithOrigin);
  const setTargetMessageId = useChatStore((state) => state.setTargetMessageId);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="w-6 h-6 text-brand-500 animate-spin" />
      </div>
    );
  }

  if (!results) {
    return null;
  }

  const contacts = (results.contacts?.items || []).slice(0, 5);
  const messages = (results.messages?.items || []).slice(0, 5);
  const files = (results.files?.items || []).slice(0, 5);

  const hasContacts = contacts.length > 0;
  const hasMessages = messages.length > 0;
  const hasFiles = files.length > 0;
  const hasAnyResults = hasContacts || hasMessages || hasFiles;

  if (!hasAnyResults) {
    return (
      <div className="flex flex-col items-center justify-center py-8 px-4 text-center">
        <p className="text-sm text-gray-500">{t('search.noResults', { query: results.query })}</p>
      </div>
    );
  }

  const handleContactClick = async (contact: ContactSearchItem) => {
    // Keep search open so user can continue browsing results
    switch (contact.type) {
      case 'ROOM': {
        setActiveRoom(contact.id);
        setActiveNavTab('chat');
        break;
      }
      case 'FRIEND': {
        // Find existing direct room or create one
        const existingRoom = rooms.find(
          (room) =>
            room.type === 'DIRECT' &&
            room.participants?.some((p) => p.id === contact.id)
        );
        if (existingRoom) {
          setActiveRoom(existingRoom.id);
        } else {
          try {
            const newRoom = await roomApi.createDirectRoom(contact.id);
            addRoom(newRoom);
            setActiveRoom(newRoom.id);
          } catch (error) {
            console.error('Failed to create direct room:', error);
          }
        }
        setActiveNavTab('chat');
        break;
      }
      case 'CHANNEL': {
        openModalWithOrigin('findChannels', { target: document.body } as unknown as React.MouseEvent);
        sessionStorage.setItem('highlightChannelId', contact.id.toString());
        break;
      }
      case 'STRANGER': {
        setViewProfileUserId(contact.id, { clientX: 0, clientY: 0 } as React.MouseEvent);
        break;
      }
    }
  };

  const handleMessageClick = (message: MessageSearchItem) => {
    // Keep search open so user can continue browsing results
    setActiveRoom(message.roomId);
    setTargetMessageId(message.id);
    setActiveNavTab('chat');
  };

  const handleFileClick = (file: FileSearchItem) => {
    // Keep search open so user can continue browsing results
    if (file.messageId) {
      setActiveRoom(file.roomId);
      setTargetMessageId(file.messageId);
      setActiveNavTab('chat');
    }
  };

  const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays === 0) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } else if (diffDays < 7) {
      return date.toLocaleDateString([], { weekday: 'short' });
    } else {
      return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  return (
    <div className="flex-1 overflow-y-auto">
      {/* Contacts Section */}
      {hasContacts && (
        <div className="border-b border-gray-100">
          <div className="flex items-center justify-between px-4 py-2 bg-gray-50">
            <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
              <Users className="w-4 h-4" />
              {t('search.contacts')}
              <span className="text-xs text-gray-400">({results.contacts?.total || 0})</span>
            </div>
            {results.contacts?.hasMore && (
              <button
                onClick={() => setActiveTab('contacts')}
                className="flex items-center gap-1 text-xs text-brand-600 hover:text-brand-700"
              >
                {t('search.seeMore')}
                <ChevronRight className="w-3 h-3" />
              </button>
            )}
          </div>
          <div className="divide-y divide-gray-50">
            {contacts.map((contact, index) => (
              <button
                key={`${contact.type}-${contact.id}-${index}`}
                onClick={() => handleContactClick(contact)}
                className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 transition-colors text-left"
              >
                <Avatar
                  src={contact.avatarUrl}
                  alt={contact.name}
                  size="sm"
                  positionX={contact.avatarPositionX}
                  positionY={contact.avatarPositionY}
                  zoom={contact.avatarZoom}
                  showOnlineStatus={contact.type === 'FRIEND' || contact.type === 'ROOM'}
                  isOnline={contact.status === 'ONLINE'}
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-800 truncate">{contact.name}</p>
                  <p className="text-xs text-gray-500 truncate">{contact.subtitle}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Messages Section */}
      {hasMessages && (
        <div className="border-b border-gray-100">
          <div className="flex items-center justify-between px-4 py-2 bg-gray-50">
            <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
              <MessageSquare className="w-4 h-4" />
              {t('search.messages')}
              <span className="text-xs text-gray-400">({results.messages?.total || 0})</span>
            </div>
            {results.messages?.hasMore && (
              <button
                onClick={() => setActiveTab('messages')}
                className="flex items-center gap-1 text-xs text-brand-600 hover:text-brand-700"
              >
                {t('search.seeMore')}
                <ChevronRight className="w-3 h-3" />
              </button>
            )}
          </div>
          <div className="divide-y divide-gray-50">
            {messages.map((message) => (
              <button
                key={message.id}
                onClick={() => handleMessageClick(message)}
                className="w-full flex items-start gap-3 px-4 py-2.5 hover:bg-gray-50 transition-colors text-left"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <span className="text-sm font-medium text-gray-800 truncate">
                      {message.senderName}
                    </span>
                    <span className="text-xs text-gray-400 flex-shrink-0">
                      {formatTimestamp(message.timestamp)}
                    </span>
                  </div>
                  <p
                    className="text-sm text-gray-600 line-clamp-2"
                    dangerouslySetInnerHTML={{ __html: sanitizeHighlightHtml(mentionsToPlainText(message.snippet)) }}
                  />
                  <p className="text-xs text-gray-400 mt-0.5 truncate">
                    {t('search.inRoom', { room: message.roomName })}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Files Section */}
      {hasFiles && (
        <div>
          <div className="flex items-center justify-between px-4 py-2 bg-gray-50">
            <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
              <File className="w-4 h-4" />
              {t('search.files')}
              <span className="text-xs text-gray-400">({results.files?.total || 0})</span>
            </div>
            {results.files?.hasMore && (
              <button
                onClick={() => setActiveTab('files')}
                className="flex items-center gap-1 text-xs text-brand-600 hover:text-brand-700"
              >
                {t('search.seeMore')}
                <ChevronRight className="w-3 h-3" />
              </button>
            )}
          </div>
          <div className="divide-y divide-gray-50">
            {files.map((file) => (
              <button
                key={file.id}
                onClick={() => handleFileClick(file)}
                className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 transition-colors text-left"
              >
                <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center flex-shrink-0">
                  <File className="w-5 h-5 text-gray-500" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-800 truncate">{file.filename}</p>
                  <div className="flex items-center gap-2 text-xs text-gray-500">
                    <span>{formatFileSize(file.fileSize)}</span>
                    <span className="text-gray-300">|</span>
                    <span className="truncate">{file.senderName}</span>
                    <span className="text-gray-300">|</span>
                    <span>{formatTimestamp(file.timestamp)}</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
