import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  MoreVertical,
  Pin,
  PinOff,
  Bell,
  BellOff,
  Tag,
  Mail,
  MailOpen,
  Trash2,
  ChevronRight,
  Plus,
  Check,
} from 'lucide-react';
import type { Room } from '../../types';
import { useClassificationStore } from '../../store/classificationStore';
import { roomSettingsApi } from '../../api/roomSettingsApi';
import { useChatStore } from '../../store/chatStore';
import { useToastStore } from '../../store/toastStore';
import { CreateClassificationModal } from './CreateClassificationModal';

interface RoomContextMenuProps {
  room: Room;
  onClose?: () => void;
}

interface MenuPosition {
  top: number;
  left: number;
  opacity: number;
}

interface SubmenuPosition {
  top: number;
  left: number;
  opacity: number;
}

export function RoomContextMenu({ room, onClose }: RoomContextMenuProps) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [showClassifySubmenu, setShowClassifySubmenu] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [menuPosition, setMenuPosition] = useState<MenuPosition>({ top: 0, left: 0, opacity: 0 });
  const [submenuPosition, setSubmenuPosition] = useState<SubmenuPosition>({ top: 0, left: 0, opacity: 0 });
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const classifyItemRef = useRef<HTMLButtonElement>(null);
  const submenuTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const classifications = useClassificationStore((state) => state.classifications);
  const fetchClassifications = useClassificationStore((state) => state.fetchClassifications);
  const updateRoom = useChatStore((state) => state.updateRoom);
  const removeRoom = useChatStore((state) => state.removeRoom);
  const addToast = useToastStore((state) => state.addToast);

  const isPinned = room.isPinned ?? false;
  const isMuted = room.isMuted ?? false;
  const isManuallyUnread = room.isManuallyUnread ?? false;
  const currentClassification = room.classification;

  // Fetch classifications when menu opens
  useEffect(() => {
    if (isOpen && classifications.length === 0) {
      fetchClassifications().catch(console.error);
    }
  }, [isOpen, classifications.length, fetchClassifications]);

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      // Check if click is outside both the button and the portal menu
      const isOutsideButton = buttonRef.current && !buttonRef.current.contains(target);
      const isOutsideMenu = menuRef.current && !menuRef.current.contains(target);

      if (isOutsideButton && isOutsideMenu) {
        setIsOpen(false);
        setShowClassifySubmenu(false);
        setShowDeleteConfirm(false);
        onClose?.();
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen, onClose]);

  // Positions are measured when the menu/submenu opens (in the event handler), so they render in place
  const measureMenuPosition = (): MenuPosition | null => {
    if (!buttonRef.current) return null;
    const buttonRect = buttonRef.current.getBoundingClientRect();
    const menuWidth = 224; // w-56 = 14rem = 224px
    const menuHeight = 200; // Approximate height

    // Calculate position - prefer below and to the left of button
    let top = buttonRect.bottom + 4;
    let left = buttonRect.right - menuWidth;

    // Adjust if menu would go off screen
    if (left < 8) left = 8;
    if (top + menuHeight > window.innerHeight - 8) {
      top = buttonRect.top - menuHeight - 4;
    }

    return { top, left, opacity: 1 };
  };

  const measureSubmenuPosition = (): SubmenuPosition | null => {
    if (!classifyItemRef.current) return null;
    const itemRect = classifyItemRef.current.getBoundingClientRect();
    const submenuWidth = 192; // w-48 = 12rem = 192px
    const submenuHeight = 250; // Approximate height

    // Position submenu to the right of the classify item
    let left = itemRect.right - 4;
    let top = itemRect.top;

    // Adjust if submenu would go off right edge
    if (left + submenuWidth > window.innerWidth - 8) {
      left = itemRect.left - submenuWidth + 4;
    }

    // Adjust if submenu would go off bottom
    if (top + submenuHeight > window.innerHeight - 8) {
      top = window.innerHeight - submenuHeight - 8;
    }

    return { top, left, opacity: 1 };
  };

  const handleToggleMenu = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isOpen) {
      const position = measureMenuPosition();
      if (position) setMenuPosition(position);
    }
    setIsOpen(!isOpen);
    if (isOpen) {
      setShowClassifySubmenu(false);
      setShowDeleteConfirm(false);
    }
  };

  const handlePin = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (isPinned) {
        await roomSettingsApi.unpinRoom(room.id);
        updateRoom(room.id, { isPinned: false, pinnedAt: undefined });
        addToast({ type: 'success', message: t('room.unpinned') });
      } else {
        const settings = await roomSettingsApi.pinRoom(room.id);
        updateRoom(room.id, { isPinned: true, pinnedAt: settings.pinnedAt });
        addToast({ type: 'success', message: t('room.pinned') });
      }
    } catch {
      addToast({ type: 'error', message: t('common.error') });
    }
    setIsOpen(false);
    onClose?.();
  };

  const handleMute = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (isMuted) {
        await roomSettingsApi.unmuteRoom(room.id);
        updateRoom(room.id, { isMuted: false, mutedAt: undefined });
        addToast({ type: 'success', message: t('room.unmuted') });
      } else {
        const settings = await roomSettingsApi.muteRoom(room.id);
        updateRoom(room.id, { isMuted: true, mutedAt: settings.mutedAt });
        addToast({ type: 'success', message: t('room.muted') });
      }
    } catch {
      addToast({ type: 'error', message: t('common.error') });
    }
    setIsOpen(false);
    onClose?.();
  };

  const handleMarkUnread = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (isManuallyUnread) {
        await roomSettingsApi.markAsRead(room.id);
        updateRoom(room.id, { isManuallyUnread: false });
        addToast({ type: 'success', message: t('room.markedAsRead') });
      } else {
        await roomSettingsApi.markAsUnread(room.id);
        updateRoom(room.id, { isManuallyUnread: true });
        addToast({ type: 'success', message: t('room.markedAsUnread') });
      }
    } catch {
      addToast({ type: 'error', message: t('common.error') });
    }
    setIsOpen(false);
    onClose?.();
  };

  const handleClassify = async (classificationId: number | null) => {
    try {
      await roomSettingsApi.classifyRoom(room.id, classificationId);
      const classification = classificationId
        ? classifications.find((c) => c.id === classificationId)
        : undefined;
      updateRoom(room.id, { classification });
      addToast({
        type: 'success',
        message: classificationId
          ? t('room.classified', { name: classification?.name })
          : t('room.classificationCleared'),
      });
    } catch {
      addToast({ type: 'error', message: t('common.error') });
    }
    setIsOpen(false);
    setShowClassifySubmenu(false);
    onClose?.();
  };

  const handleDelete = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!showDeleteConfirm) {
      setShowDeleteConfirm(true);
      return;
    }

    try {
      await roomSettingsApi.deleteRoom(room.id);
      removeRoom(room.id);
      addToast({ type: 'success', message: t('room.deleted') });
    } catch {
      addToast({ type: 'error', message: t('common.error') });
    }
    setIsOpen(false);
    setShowDeleteConfirm(false);
    onClose?.();
  };

  // Hover handlers for submenu with delay
  const handleClassifyMouseEnter = () => {
    if (submenuTimeoutRef.current) {
      clearTimeout(submenuTimeoutRef.current);
      submenuTimeoutRef.current = null;
    }
    if (!showClassifySubmenu) {
      const position = measureSubmenuPosition();
      if (position) setSubmenuPosition(position);
    }
    setShowClassifySubmenu(true);
  };

  const handleClassifyMouseLeave = () => {
    submenuTimeoutRef.current = setTimeout(() => {
      setShowClassifySubmenu(false);
    }, 150);
  };

  // Clean up timeout on unmount
  useEffect(() => {
    return () => {
      if (submenuTimeoutRef.current) {
        clearTimeout(submenuTimeoutRef.current);
      }
    };
  }, []);

  return (
    <>
      {/* Three-dot button */}
      <button
        ref={buttonRef}
        onClick={handleToggleMenu}
        className="p-1 rounded hover:bg-gray-200 transition-colors"
        aria-label={t('common.moreOptions')}
      >
        <MoreVertical className="w-4 h-4 text-gray-500" />
      </button>

      {/* Dropdown menu - rendered in portal to avoid overflow clipping */}
      {isOpen && createPortal(
        <div
          ref={menuRef}
          className="fixed w-56 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-[100] transition-opacity duration-75"
          style={{
            top: menuPosition.top,
            left: menuPosition.left,
            opacity: menuPosition.opacity,
          }}
        >
          {/* Pin/Unpin */}
          <button
            onClick={handlePin}
            className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
          >
            {isPinned ? (
              <>
                <PinOff className="w-4 h-4" />
                <span>{t('room.unpin')}</span>
              </>
            ) : (
              <>
                <Pin className="w-4 h-4" />
                <span>{t('room.pin')}</span>
              </>
            )}
          </button>

          {/* Mute/Unmute */}
          <button
            onClick={handleMute}
            className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
          >
            {isMuted ? (
              <>
                <BellOff className="w-4 h-4" />
                <span>{t('room.unmute')}</span>
              </>
            ) : (
              <>
                <Bell className="w-4 h-4" />
                <span>{t('room.mute')}</span>
              </>
            )}
          </button>

          {/* Divider */}
          <div className="my-1 border-t border-gray-200" />

          {/* Classify */}
          <button
            ref={classifyItemRef}
            onMouseEnter={handleClassifyMouseEnter}
            onMouseLeave={handleClassifyMouseLeave}
            className={`w-full flex items-center justify-between px-3 py-2 text-sm text-gray-700 transition-colors ${
              showClassifySubmenu ? 'bg-gray-100' : 'hover:bg-gray-100'
            }`}
          >
            <div className="flex items-center gap-3">
              <Tag className="w-4 h-4" />
              <span>{t('room.classify')}</span>
            </div>
            <ChevronRight className="w-4 h-4" />
          </button>

          {/* Mark as Read/Unread */}
          <button
            onClick={handleMarkUnread}
            className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
          >
            {isManuallyUnread ? (
              <>
                <MailOpen className="w-4 h-4" />
                <span>{t('room.markAsRead')}</span>
              </>
            ) : (
              <>
                <Mail className="w-4 h-4" />
                <span>{t('room.markAsUnread')}</span>
              </>
            )}
          </button>

          {/* Divider */}
          <div className="my-1 border-t border-gray-200" />

          {/* Delete */}
          <button
            onClick={handleDelete}
            className={`w-full flex items-center gap-3 px-3 py-2 text-sm transition-colors ${
              showDeleteConfirm
                ? 'bg-red-50 text-red-600 hover:bg-red-100'
                : 'text-red-600 hover:bg-red-50'
            }`}
          >
            <Trash2 className="w-4 h-4" />
            <span>
              {showDeleteConfirm ? t('room.confirmDelete') : t('room.delete')}
            </span>
          </button>

          {/* Classification submenu */}
          {showClassifySubmenu && (
            <div
              className="fixed bg-white rounded-lg shadow-lg border border-gray-200 py-1 min-w-48 w-max max-w-64 z-[101] transition-opacity duration-75"
              style={{
                top: submenuPosition.top,
                left: submenuPosition.left,
                opacity: submenuPosition.opacity,
              }}
              onMouseEnter={handleClassifyMouseEnter}
              onMouseLeave={handleClassifyMouseLeave}
            >
              {/* Clear classification */}
              {currentClassification && (
                <>
                  <button
                    onClick={() => handleClassify(null)}
                    className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
                  >
                    <span className="w-3 h-3" />
                    <span className="flex-1 text-left whitespace-nowrap">{t('room.clearClassification')}</span>
                  </button>
                  <div className="my-1 border-t border-gray-200" />
                </>
              )}

              {/* Existing classifications */}
              {classifications.map((classification) => (
                <button
                  key={classification.id}
                  onClick={() => handleClassify(classification.id)}
                  className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
                >
                  <div
                    className="w-3 h-3 rounded-full flex-shrink-0"
                    style={{ backgroundColor: classification.color }}
                  />
                  <span className="flex-1 text-left truncate">{classification.name}</span>
                  {currentClassification?.id === classification.id && (
                    <Check className="w-4 h-4 text-brand-600 flex-shrink-0" />
                  )}
                </button>
              ))}

              {/* No classifications message */}
              {classifications.length === 0 && (
                <div className="px-3 py-2 text-sm text-gray-500 italic whitespace-nowrap">
                  {t('room.noClassifications')}
                </div>
              )}

              {/* Divider */}
              <div className="my-1 border-t border-gray-200" />

              {/* Create new classification */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setShowCreateModal(true);
                  setIsOpen(false);
                  setShowClassifySubmenu(false);
                }}
                className="w-full flex items-center gap-3 px-3 py-2 text-sm text-brand-600 hover:bg-brand-50 transition-colors"
              >
                <Plus className="w-4 h-4 flex-shrink-0" />
                <span className="whitespace-nowrap">{t('room.createClassification')}</span>
              </button>
            </div>
          )}
        </div>,
        document.body
      )}

      {/* Create Classification Modal */}
      <CreateClassificationModal
        isOpen={showCreateModal}
        onClose={() => {
          setShowCreateModal(false);
          onClose?.();
        }}
        onCreated={(classificationId) => {
          handleClassify(classificationId);
        }}
      />
    </>
  );
}
