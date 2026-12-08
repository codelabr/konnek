import { CornerUpRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../common/Avatar';
import type { Message, RoomType } from '../../types';
import { useState, forwardRef, memo, useCallback, useMemo } from 'react';
import { ReactionDetailsModal } from './ReactionDetailsModal';
import { MessageActionBar } from './MessageActionBar';
import { ImageMessage } from './ImageMessage';
import { ImageGalleryMessage } from './ImageGalleryMessage';
import { VideoMessage } from './VideoMessage';
import { PollMessage } from './PollMessage';
import { LocationMessage } from '../location/LocationMessage';
import { useAuthStore } from '../../store/authStore';
import { useUIStore } from '../../store/uiStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useFormattedTime } from '../../hooks/useFormattedTime';
import { useDownload } from '../../contexts/downloadContextValue';
import { useMessageActions } from '../../hooks/useMessageActions';
import { useDisplayName } from '../../hooks/useDisplayName';
import { analyzeEmojiContent } from '../../utils/emojiUtils';
import { ReadReceipt } from './bubble/ReadReceipt';
import { MediaCaption } from './bubble/MediaCaption';
import { FileMessageBody } from './bubble/FileMessageBody';
import { TextMessageBody } from './bubble/TextMessageBody';
import { ReactionBadges } from './bubble/ReactionBadges';
import { AudioMessageBody } from './bubble/AudioMessageBody';
import { ForwardedCommentBubble } from './bubble/ForwardedCommentBubble';
import { useBubbleActionBar } from './bubble/useBubbleActionBar';
import {
  ACTION_BAR_MESSAGE_TYPES,
  DOWNLOADABLE_MESSAGE_TYPES,
  EDITABLE_MESSAGE_TYPES,
  KNOWN_MESSAGE_TYPES,
  getFontSizeClass,
  getMarginClass,
  getMessageDownloadInfo,
  getPaddingClass,
  isDocumentFileMessage,
  isReadByOthers,
} from './bubble/bubbleUtils';

interface MessageBubbleProps {
  message: Message;
  isSent: boolean;
  showAvatar: boolean;
  isGrouped: boolean;
  roomType: RoomType;
  /** Whether this is the newest message in the chat (for animated emoji auto-play) */
  isNewest?: boolean;
}

// Memoized: the list re-renders on every new message/typing/presence change, but a bubble
// only needs to when its own props (primitives + the store's `message` object) change.
export const MessageBubble = memo(forwardRef<HTMLDivElement, MessageBubbleProps>(
  ({ message, isSent, showAvatar, isGrouped, roomType, isNewest = false }, ref) => {
    const { t } = useTranslation();
    const [showReactionDetails, setShowReactionDetails] = useState(false);
    const currentUser = useAuthStore((state) => state.user);

    // Get display name with nickname support for message sender
    const senderDisplayName = useDisplayName(message.sender.id, message.sender.displayName);
    const setViewProfileUserId = useUIStore((state) => state.setViewProfileUserId);
    const [quoteShaking, setQuoteShaking] = useState(false);
    const { downloadFiles } = useDownload();

    // Audio visualizer state
    const [audioAnalyserNode, setAudioAnalyserNode] = useState<AnalyserNode | null>(null);
    const [isAudioPlaying, setIsAudioPlaying] = useState(false);

    // Handle audio state changes from AudioMessage
    const handleAudioStateChange = useCallback((state: { analyserNode: AnalyserNode | null; isPlaying: boolean }) => {
      setAudioAnalyserNode(state.analyserNode);
      setIsAudioPlaying(state.isPlaying);
    }, []);

    // Determine if action bar should be shown for this message type
    const supportsActionBar = ACTION_BAR_MESSAGE_TYPES.includes(message.type);
    const {
      showActionBar,
      setShowActionBar,
      interactionTime,
      handleMouseEnter,
      handleMouseLeave,
      handleBarHover,
      handleTouchStart,
      handleTouchEnd,
      handleMenuOpenChange,
    } = useBubbleActionBar(supportsActionBar);

    // Get message time limits from settings store
    // Subscribe directly to clientSettings to ensure re-render when settings are fetched
    const clientSettings = useSettingsStore((state) => state.clientSettings);
    const messageEditTimeLimitMinutes = clientSettings?.messageEditTimeLimitMinutes ?? 60;
    const messageWithdrawTimeLimitMinutes = clientSettings?.messageWithdrawTimeLimitMinutes ?? 60;

    // Get appearance settings
    const fontSize = useSettingsStore((state) => state.local.fontSize);
    const messageDensity = useSettingsStore((state) => state.local.messageDensity);
    const showLinkPreviews = useSettingsStore((state) => state.synced?.showLinkPreviews ?? true);

    const fontSizeClass = useMemo(() => getFontSizeClass(fontSize), [fontSize]);
    const paddingClass = useMemo(() => getPaddingClass(messageDensity), [messageDensity]);
    const marginClass = useMemo(() => getMarginClass(messageDensity), [messageDensity]);

    // Determine if message type supports editing (sent by current user)
    const isEditableType = useMemo(() => {
      if (!isSent) return false;
      return EDITABLE_MESSAGE_TYPES.includes(message.type);
    }, [isSent, message.type]);

    // Determine if edit time has expired
    const isEditExpired = useMemo(() => {
      if (!isEditableType) return true;
      const messageTime = new Date(message.timestamp).getTime();
      const timeLimitMs = messageEditTimeLimitMinutes * 60 * 1000;
      return (interactionTime - messageTime) >= timeLimitMs;
    }, [isEditableType, message.timestamp, messageEditTimeLimitMinutes, interactionTime]);

    // Can edit = editable type and not expired
    const canEdit = isEditableType && !isEditExpired;

    // Determine if withdraw time has expired (for sent messages)
    const isWithdrawExpired = useMemo(() => {
      if (!isSent) return true;
      const messageTime = new Date(message.timestamp).getTime();
      const timeLimitMs = messageWithdrawTimeLimitMinutes * 60 * 1000;
      return (interactionTime - messageTime) >= timeLimitMs;
    }, [isSent, message.timestamp, messageWithdrawTimeLimitMinutes, interactionTime]);

    const isDownloadable = DOWNLOADABLE_MESSAGE_TYPES.includes(message.type);

    // Get download files for this message
    const downloadInfo = useMemo(() => {
      if (!isDownloadable) return null;
      return getMessageDownloadInfo(message);
    }, [message, isDownloadable]);

    // Handle download
    const handleDownload = useCallback(() => {
      if (downloadInfo) {
        downloadFiles(downloadInfo.files);
      }
    }, [downloadInfo, downloadFiles]);

    const timestamp = useFormattedTime(message.timestamp);

    // Analyze emoji content for TEXT messages
    const messageText: string | undefined = message.content?.text;
    const emojiInfo = useMemo(() => {
      if (message.type === 'TEXT' && messageText) {
        return analyzeEmojiContent(messageText);
      }
      return null;
    }, [message.type, messageText]);

    // Check if this is an emoji-only message (for special timestamp handling)
    const isEmojiOnly = emojiInfo?.isEmojiOnly ?? false;

    // Check if this is a single animated emoji message
    const isSingleAnimatedEmoji = isEmojiOnly && emojiInfo?.count === 1;

    // Determine content type for styling
    const isMediaMessage = ['IMAGE', 'IMAGE_GALLERY', 'VIDEO', 'GIF'].includes(message.type);
    const isLocationMessage = ['LOCATION', 'LIVE_LOCATION'].includes(message.type);
    const isDocumentMessage = message.type === 'FILE' && isDocumentFileMessage(message);
    const isFullBleed = isMediaMessage || isDocumentMessage || isLocationMessage;

    // Detect forwarded messages
    const forwarded = message.content?.forwarded;
    const forwardedPersonalMessage = message.content?.personalMessage;
    const isForwarded = !!forwarded;
    const hasForwardedComment = isForwarded && !!forwardedPersonalMessage;

    const {
      currentUserReaction,
      handleReact,
      handleRemoveReaction,
      handleQuote,
      handleQuoteClick,
      handleForward,
      handleCopy,
      handlePin,
      handleDeleteForMe,
      handleDeleteForEveryone,
      handleEdit,
    } = useMessageActions({ message, senderDisplayName, setShowActionBar, setQuoteShaking });

    // Poll messages are rendered centered with separator line.
    // This early return must stay after every hook call above.
    const isPollMessage = message.type === 'POLL';
    if (isPollMessage && message.content?.pollId) {
      return (
        <div ref={ref} className="my-4">
          {/* Separator line with creator name capsule */}
          <div className="flex items-center gap-3 mb-3">
            <div className="flex-1 h-px bg-gray-200" />
            <span className="text-xs text-gray-500 bg-gray-100 border border-gray-200 px-3 py-1 rounded-full whitespace-nowrap">
              {t('poll.pollBy', { name: senderDisplayName })}
            </span>
            <div className="flex-1 h-px bg-gray-200" />
          </div>
          {/* Centered poll card */}
          <div className="flex justify-center">
            <div className="w-full max-w-lg">
              <PollMessage
                pollId={message.content.pollId}
                initialPoll={message.content.poll}
                timestamp={timestamp}
                message={message}
                roomId={message.roomId}
              />
            </div>
          </div>
        </div>
      );
    }

    return (
      <div
        ref={ref}
        className={'flex flex-col ' + marginClass + ' ' + (isSent ? 'items-end' : 'items-start')}
      >
        {/* Sender info row - Avatar and Display Name for GROUP/CHANNEL rooms */}
        {!isSent && showAvatar && !isGrouped && roomType !== 'DIRECT' && (
          <div className="flex items-center gap-2 mb-1">
            <div
              className="flex-shrink-0 cursor-pointer"
              onClick={(e) => setViewProfileUserId(message.sender.id, e)}
            >
              <Avatar
                src={message.sender.avatarUrl}
                alt={senderDisplayName}
                size="sm"
                positionX={message.sender.avatarPositionX}
                positionY={message.sender.avatarPositionY}
                zoom={message.sender.avatarZoom}
              />
            </div>
            <span
              className="text-xs font-medium text-gray-500 cursor-pointer hover:text-gray-700 hover:underline"
              onClick={(e) => setViewProfileUserId(message.sender.id, e)}
            >
              {senderDisplayName}
            </span>
          </div>
        )}

        {/* Message row */}
        <div className={'flex gap-2 ' + (isSent ? 'justify-end' : 'justify-start')}>
          {/* Avatar for DIRECT rooms only */}
          {!isSent && showAvatar && !isGrouped && roomType === 'DIRECT' && (
            <div
              className="flex-shrink-0 pt-1 cursor-pointer"
              onClick={(e) => setViewProfileUserId(message.sender.id, e)}
            >
              <Avatar
                src={message.sender.avatarUrl}
                alt={senderDisplayName}
                size="sm"
                positionX={message.sender.avatarPositionX}
                positionY={message.sender.avatarPositionY}
                zoom={message.sender.avatarZoom}
              />
            </div>
          )}

          {/* Spacer for alignment - matches avatar width */}
          {!isSent && (!showAvatar || isGrouped || roomType !== 'DIRECT') && (
            <div className="flex-shrink-0 w-8" />
          )}

          <div className={'flex flex-col ' + (isSent ? 'items-end' : 'items-start') +
          (message.reactions && message.reactions.length > 0 ? ' pb-4' : '')}>

          {/* Forwarded header - above bubble */}
          {isForwarded && (
            <div className={'flex items-center gap-1 mb-1.5 px-1 ' + (isSent ? 'justify-end' : 'justify-start')}>
              <CornerUpRight className="w-3 h-3 text-gray-400" />
              <span className="text-[11px] text-gray-400">
                {t('forward.forwardedFrom', 'Forwarded from')}{' '}
                <span className="font-semibold text-gray-500">{forwarded.originalSenderName || 'Unknown'}</span>
              </span>
            </div>
          )}

          <div
            className={'relative flex flex-col ' + (isSent ? 'items-end' : 'items-start')}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={handleTouchEnd}
          >
            <div
              className={'rounded-2xl max-w-md w-fit break-words overflow-hidden shadow-sm ring-1 ' +
                (isFullBleed ? '' : paddingClass + ' ') +
                (isSent
                  ? (isForwarded ? 'bg-brand-50' : 'bg-brand-100') + ' text-gray-800 ring-brand-200 ' +
                    (hasForwardedComment ? 'rounded-br-sm' : 'rounded-br-md')
                  : (isForwarded ? 'bg-gray-50' : 'bg-white') + ' text-gray-800 ring-gray-200 ' +
                    (hasForwardedComment ? 'rounded-bl-sm' : 'rounded-bl-md'))
              }
            >
              {/* Audio message */}
              {message.type === 'AUDIO' && (
                <AudioMessageBody
                  message={message}
                  isSent={isSent}
                  fontSizeClass={fontSizeClass}
                  analyserNode={audioAnalyserNode}
                  isPlaying={isAudioPlaying}
                  onAudioStateChange={handleAudioStateChange}
                  onMentionClick={setViewProfileUserId}
                />
              )}

              {/* Image message */}
              {message.type === 'IMAGE' && (
                <div className="relative">
                  <ImageMessage
                    mediaId={message.media?.id || message.content?.mediaId}
                    filename={message.content?.filename || 'image'}
                    isSent={isSent}
                  />
                  <MediaCaption
                    message={message}
                    isSent={isSent}
                    timestamp={timestamp}
                    fontSizeClass={fontSizeClass}
                    currentUserId={currentUser?.id}
                    onMentionClick={setViewProfileUserId}
                  />
                </div>
              )}

              {/* GIF message */}
              {message.type === 'GIF' && message.content?.url && (
                <div className="relative">
                  <img
                    src={message.content.url}
                    alt="GIF"
                    className="w-full max-h-72 object-cover"
                    loading="lazy"
                  />
                  {/* GIPHY attribution */}
                  <span className="absolute bottom-2 left-2 text-[9px] font-bold text-white/70 tracking-wider drop-shadow-md">
                    GIPHY
                  </span>
                  {/* Timestamp overlay */}
                  <div className="absolute bottom-2 right-2 bg-black/50 text-white text-xs px-2 py-0.5 rounded-full flex items-center gap-1">
                    <span>{timestamp}{message.isEdited && ` (${t('message.edited')})`}</span>
                    {isSent && <ReadReceipt message={message} isSent={isSent} currentUserId={currentUser?.id} />}
                  </div>
                </div>
              )}

              {/* Image gallery message */}
              {message.type === 'IMAGE_GALLERY' && message.content?.images && (
                <div className="relative">
                  <ImageGalleryMessage
                    images={message.content.images}
                    isSent={isSent}
                  />
                  <MediaCaption
                    message={message}
                    isSent={isSent}
                    timestamp={timestamp}
                    fontSizeClass={fontSizeClass}
                    currentUserId={currentUser?.id}
                    onMentionClick={setViewProfileUserId}
                  />
                </div>
              )}

              {/* Video message */}
              {message.type === 'VIDEO' && (
                <div className="relative">
                  <VideoMessage
                    mediaId={message.media?.id || message.content?.mediaId}
                    filename={message.content?.filename || 'video'}
                    isSent={isSent}
                  />
                  <MediaCaption
                    message={message}
                    isSent={isSent}
                    timestamp={timestamp}
                    fontSizeClass={fontSizeClass}
                    currentUserId={currentUser?.id}
                    onMentionClick={setViewProfileUserId}
                  />
                </div>
              )}

              {/* File message */}
              {message.type === 'FILE' && (
                <FileMessageBody
                  message={message}
                  isSent={isSent}
                  timestamp={timestamp}
                  fontSizeClass={fontSizeClass}
                  currentUserId={currentUser?.id}
                  onMentionClick={setViewProfileUserId}
                />
              )}

              {/* Text message (default) */}
              {message.type === 'TEXT' && message.content?.text && (
                <TextMessageBody
                  message={message}
                  text={message.content.text}
                  isSent={isSent}
                  timestamp={timestamp}
                  fontSizeClass={fontSizeClass}
                  showLinkPreviews={showLinkPreviews}
                  isEmojiOnly={isEmojiOnly}
                  isSingleAnimatedEmoji={isSingleAnimatedEmoji}
                  isNewest={isNewest}
                  quoteShaking={quoteShaking}
                  currentUserId={currentUser?.id}
                  onQuoteClick={handleQuoteClick}
                  onMentionClick={setViewProfileUserId}
                />
              )}

              {/* Location message */}
              {(message.type === 'LOCATION' || message.type === 'LIVE_LOCATION') && message.content?.location && (
                <LocationMessage
                  location={{
                    latitude: message.content.location.latitude,
                    longitude: message.content.location.longitude,
                    type: message.type === 'LIVE_LOCATION' ? 'LIVE' : 'CURRENT',
                    status: message.content.location.status,
                    locationShareId: message.content.location.locationShareId,
                    startedAt: message.content.location.startedAt,
                    endedAt: message.content.location.endedAt,
                    durationMinutes: message.content.location.durationMinutes,
                    updatedAt: message.content.location.updatedAt,
                  }}
                  sender={message.sender}
                  timestamp={timestamp}
                  isSent={isSent}
                  readByOthers={isReadByOthers(message, currentUser?.id)}
                  hideTimestamp={hasForwardedComment}
                />
              )}

              {/* Unknown message type fallback */}
              {!KNOWN_MESSAGE_TYPES.includes(message.type) && (
                <p className={`${fontSizeClass} opacity-70`}>
                  {message.content?.text || JSON.stringify(message.content)}
                </p>
              )}

              {/* Timestamp for non-full-bleed content (TEXT, AUDIO, unknown, default FILE) */}
              {/* Skip for emoji-only messages as they have inline timestamp */}
              {/* Skip when forwarded comment exists - timestamp moves to comment bubble */}
              {/* TEXT and AUDIO (without caption) use absolute positioning, others use mt-2 */}
              {!isFullBleed && !isEmojiOnly && !hasForwardedComment && (
                <div className={'flex items-center justify-end gap-1 text-xs ' +
                  (message.type === 'TEXT' || (message.type === 'AUDIO' && !message.content?.text)
                    ? 'absolute bottom-2 right-3 '
                    : 'mt-2 ') +
                  (isSent ? 'text-gray-500' : 'text-gray-400')}>
                  <span className="opacity-70">
                    {timestamp}
                    {message.isEdited && (
                      <span className="ml-1 italic">({t('message.edited')})</span>
                    )}
                  </span>
                  {isSent && <ReadReceipt message={message} isSent={isSent} currentUserId={currentUser?.id} />}
                </div>
              )}
            </div>

            {/* Forwarded comment bubble - below main bubble */}
            {hasForwardedComment && (
              <ForwardedCommentBubble
                message={message}
                comment={forwardedPersonalMessage}
                isSent={isSent}
                timestamp={timestamp}
                paddingClass={paddingClass}
                fontSizeClass={fontSizeClass}
                currentUserId={currentUser?.id}
              />
            )}

            {/* Message Action Bar - positioned above bubble */}
            {supportsActionBar && (
              <MessageActionBar
                message={message}
                isSent={isSent}
                isVisible={showActionBar}
                onReact={handleReact}
                onQuote={handleQuote}
                onForward={handleForward}
                onCopy={handleCopy}
                onPin={handlePin}
                onEdit={handleEdit}
                canEdit={canEdit}
                isEditableType={isEditableType}
                isEditExpired={isEditExpired}
                editTimeLimitMinutes={messageEditTimeLimitMinutes}
                isWithdrawExpired={isWithdrawExpired}
                withdrawTimeLimitMinutes={messageWithdrawTimeLimitMinutes}
                onDeleteForMe={handleDeleteForMe}
                onDeleteForEveryone={handleDeleteForEveryone}
                onDownload={downloadInfo ? handleDownload : undefined}
                downloadCount={downloadInfo?.count}
                onMenuOpenChange={handleMenuOpenChange}
                onBarHover={handleBarHover}
                currentUserReaction={currentUserReaction}
              />
            )}

            {/* Reaction badges - shown below bubble */}
            {message.reactions && message.reactions.length > 0 && (
              <ReactionBadges
                message={message}
                isSent={isSent}
                currentUser={currentUser}
                currentUserReaction={currentUserReaction}
                onRemoveReaction={handleRemoveReaction}
                onShowDetails={() => setShowReactionDetails(true)}
              />
            )}

            {showReactionDetails && (
              <ReactionDetailsModal
                reactions={message.reactions || []}
                onClose={() => setShowReactionDetails(false)}
              />
            )}
          </div>
        </div>
        </div>{/* Close message row div */}
      </div>
    );
  }
));

MessageBubble.displayName = 'MessageBubble';
