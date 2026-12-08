import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle, BarChart3, Check, Clock, Lock, LockOpen, MoreVertical, Pencil, Trash2, Trophy, Users } from 'lucide-react';
import { pollApi } from '../../api/pollApi';
import { useAuthStore } from '../../store/authStore';
import { useChatStore } from '../../store/chatStore';
import { useToastStore } from '../../store/toastStore';
import { Avatar } from '../common/Avatar';
import { EditPollDialog } from './EditPollDialog';
import type { Poll, PollOption, Message } from '../../types';

// Neutral color scheme for polls
const pollColors = {
  bg: 'bg-gray-100',
  text: 'text-gray-700',
  textMuted: 'text-gray-500',
  border: 'ring-gray-200',
  borderColor: 'border-gray-200',
  accent: 'text-gray-600',
  buttonBg: 'bg-gray-500 text-white',
  progressBg: 'bg-gray-200',
  progressFill: 'bg-gray-400',
};

interface PollMessageProps {
  pollId: number;
  initialPoll?: Poll;
  timestamp: string;
  message: Message;
  roomId: number;
}

export function PollMessage({ pollId, initialPoll, timestamp, message, roomId }: PollMessageProps) {
  const { t } = useTranslation();
  const currentUser = useAuthStore((state) => state.user);
  const [poll, setPoll] = useState<Poll | null>(initialPoll || null);
  const [isLoading, setIsLoading] = useState(!initialPoll);
  const [isVoting, setIsVoting] = useState(false);
  const [isChangingVote, setIsChangingVote] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [expandedOption, setExpandedOption] = useState<number | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close menu when clicking outside
  useEffect(() => {
    if (!showMenu) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowMenu(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showMenu]);

  // Always load fresh poll data from API (initialPoll may be stale or incomplete)
  useEffect(() => {
    const loadPollData = async () => {
      try {
        const data = await pollApi.getPoll(pollId);
        setPoll(data);
      } catch (error) {
        console.error('Failed to load poll:', error);
        if (initialPoll) {
          setPoll(initialPoll);
        }
      } finally {
        setIsLoading(false);
      }
    };

    loadPollData();
  }, [pollId]); // Only depend on pollId, not initialPoll

  const handleVote = async (optionId: number) => {
    if (!poll?.isActive || isVoting) return;

    setIsVoting(true);
    try {
      const updatedPoll = await pollApi.vote(poll.id, optionId);
      setPoll(updatedPoll);
      setIsChangingVote(false);
    } catch (error) {
      console.error('Failed to vote:', error);
    } finally {
      setIsVoting(false);
    }
  };

  const handleChangeVote = () => {
    setIsChangingVote(true);
  };

  const handleClosePoll = async () => {
    if (!poll) return;

    try {
      const updatedPoll = await pollApi.closePoll(poll.id);
      setPoll(updatedPoll);
      setShowMenu(false);
    } catch (error) {
      console.error('Failed to close poll:', error);
    }
  };

  const handleDeletePoll = async () => {
    if (!poll) return;

    setShowMenu(false);

    // Store message data for potential undo
    const messageIndex = useChatStore.getState().getMessageIndex(roomId, message.id);
    const messageToRestore = { ...message };

    // Optimistically remove message from UI
    useChatStore.getState().deleteMessage(roomId, message.id);

    // Track if undo was clicked
    let undoClicked = false;

    // Show toast with undo option
    useToastStore.getState().addToast({
      message: t('poll.deleted'),
      type: 'info',
      action: {
        label: t('common.undo'),
        onClick: () => {
          undoClicked = true;
          // Restore message on undo
          useChatStore.getState().restoreMessage(roomId, messageToRestore, messageIndex);
        },
      },
      duration: 5000,
    });

    // Wait for toast duration then send delete request if not undone
    setTimeout(async () => {
      if (!undoClicked) {
        try {
          await pollApi.deletePoll(poll.id);
        } catch (error) {
          console.error('Failed to delete poll:', error);
          // Restore message on error
          useChatStore.getState().restoreMessage(roomId, messageToRestore, messageIndex);
          useToastStore.getState().addToast({
            message: t('poll.errorDeleteFailed'),
            type: 'error',
          });
        }
      }
    }, 5000);
  };

  const handleReopenPoll = async () => {
    if (!poll) return;

    try {
      const updatedPoll = await pollApi.reopenPoll(poll.id);
      setPoll(updatedPoll);
      setShowMenu(false);
    } catch (error) {
      console.error('Failed to reopen poll:', error);
    }
  };

  // Update poll when receiving WebSocket updates
  useEffect(() => {
    const handlePollUpdate = (event: CustomEvent<Poll>) => {
      if (event.detail.id === pollId) {
        setPoll(event.detail);
      }
    };

    window.addEventListener('poll-updated', handlePollUpdate);
    return () => window.removeEventListener('poll-updated', handlePollUpdate);
  }, [pollId]);

  // Handle poll deletion via WebSocket
  useEffect(() => {
    const handlePollDeleted = (event: CustomEvent<{ pollId: number; messageId: number }>) => {
      if (event.detail.pollId === pollId) {
        setPoll(null); // Mark as deleted locally
      }
    };

    window.addEventListener('poll-deleted', handlePollDeleted);
    return () => window.removeEventListener('poll-deleted', handlePollDeleted);
  }, [pollId]);

  if (isLoading) {
    return (
      <div className="w-80 rounded-2xl bg-white ring-1 ring-gray-200 shadow-sm animate-pulse">
        <div className="px-4 py-3 border-b border-gray-100">
          <div className="h-4 rounded w-3/4 bg-gray-200" />
        </div>
        <div className="p-4 space-y-2">
          <div className="h-10 rounded bg-gray-100" />
          <div className="h-10 rounded bg-gray-100" />
          <div className="h-10 rounded bg-gray-100" />
        </div>
      </div>
    );
  }

  if (!poll) {
    return (
      <div className="w-80 p-4 rounded-2xl bg-white ring-1 ring-gray-200 shadow-sm">
        <p className="text-sm text-gray-500">{t('poll.notFound')}</p>
      </div>
    );
  }

  const isCreator = currentUser?.id === poll.creator.id;
  const hasVoted = poll.myVote !== null && poll.myVote !== undefined;

  const isPollExpired = poll.expiresAt && new Date(poll.expiresAt) <= new Date() && !poll.closedAt;
  const isPollActive = poll.isActive && !poll.closedAt && !isPollExpired;
  const isPollClosed = !!poll.closedAt;

  // Can reopen if poll has no expiration OR expiration is in the future
  const canReopenPoll = isPollClosed && (!poll.expiresAt || new Date(poll.expiresAt) > new Date());

  const winningOption = !isPollActive
    ? poll.options.reduce((max, opt) => (opt.voteCount > max.voteCount ? opt : max), poll.options[0])
    : null;

  const getTimeRemaining = () => {
    if (!poll.expiresAt) return null;
    const expires = new Date(poll.expiresAt);
    const now = new Date();
    const diff = expires.getTime() - now.getTime();

    if (diff <= 0) return null; // Don't show in footer, will be shown in badge

    const hours = Math.floor(diff / (1000 * 60 * 60));
    const days = Math.floor(hours / 24);

    if (days > 0) return t('poll.endsInDays', { count: days });
    if (hours > 0) return t('poll.endsInHours', { count: hours });
    return t('poll.endsInMinutes', { count: Math.floor(diff / (1000 * 60)) });
  };

  const getExpiredTimeAgo = () => {
    if (!poll.expiresAt) return null;
    const expires = new Date(poll.expiresAt);
    const now = new Date();
    const diff = now.getTime() - expires.getTime();

    if (diff < 0) return null; // Not expired yet

    const minutes = Math.floor(diff / (1000 * 60));
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) return t('poll.expiredDaysAgo', { count: days });
    if (hours > 0) return t('poll.expiredHoursAgo', { count: hours });
    return t('poll.expiredMinutesAgo', { count: minutes || 1 });
  };

  const getStatusBadge = () => {
    if (poll.closedAt) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-gray-200 text-gray-600 text-xs font-medium rounded-full">
          <Lock className="w-3 h-3" />
          {t('poll.closed')}
        </span>
      );
    }
    if (isPollExpired) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-100 text-amber-700 text-xs font-medium rounded-full">
          <AlertCircle className="w-3 h-3" />
          {getExpiredTimeAgo()}
        </span>
      );
    }
    if (poll.isAnonymous) {
      return (
        <span className={`inline-flex items-center gap-1 px-2 py-0.5 ${pollColors.bg} ${pollColors.textMuted} text-xs font-medium rounded-full`}>
          {t('poll.anonymous')}
        </span>
      );
    }
    return null;
  };

  return (
    <>
      <div className={`w-full rounded-2xl bg-white ring-1 ${pollColors.border} shadow-sm overflow-hidden`}>
        {/* Header with neutral accent */}
        <div className={`px-4 py-2.5 flex items-center justify-between ${pollColors.bg} border-b ${pollColors.borderColor}`}>
          <div className="flex items-center gap-2">
            <div className={`w-7 h-7 rounded-full ${pollColors.buttonBg} flex items-center justify-center`}>
              <BarChart3 className="w-4 h-4" />
            </div>
            <span className={`text-xs font-semibold uppercase tracking-wide ${pollColors.text}`}>
              {t('poll.poll')}
            </span>
            {getStatusBadge()}
          </div>

          {isCreator && (isPollActive || isPollClosed) && (
            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setShowMenu(!showMenu)}
                className="p-1 rounded transition-colors hover:bg-gray-200"
              >
                <MoreVertical className={`w-4 h-4 ${pollColors.accent}`} />
              </button>

              {showMenu && (
                <div className="absolute right-0 top-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg py-1 z-10">
                  {/* Active poll menu options */}
                  {isPollActive && (
                    <>
                      <button
                        onClick={() => {
                          setShowMenu(false);
                          setShowEditDialog(true);
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 whitespace-nowrap"
                      >
                        <Pencil className="w-4 h-4 flex-shrink-0" />
                        {t('poll.editPoll')}
                      </button>
                      <button
                        onClick={handleClosePoll}
                        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 whitespace-nowrap"
                      >
                        <Lock className="w-4 h-4 flex-shrink-0" />
                        {t('poll.closePoll')}
                      </button>
                    </>
                  )}
                  {/* Closed poll menu options */}
                  {isPollClosed && canReopenPoll && (
                    <button
                      onClick={handleReopenPoll}
                      className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 whitespace-nowrap"
                    >
                      <LockOpen className="w-4 h-4 flex-shrink-0" />
                      {t('poll.reopenPoll')}
                    </button>
                  )}
                  {/* Delete option for both active and closed polls */}
                  <button
                    onClick={handleDeletePoll}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50 whitespace-nowrap"
                  >
                    <Trash2 className="w-4 h-4 flex-shrink-0" />
                    {t('poll.deletePoll')}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Question */}
        <div className="px-4 py-3">
          <p className="text-base font-medium text-gray-800">{poll.question}</p>
        </div>

        {/* Options */}
        <div className="px-4 pb-3 space-y-2">
          {poll.options.map((option) => (
            <PollOptionItem
              key={option.id}
              option={option}
              poll={poll}
              isSelected={poll.myVote === option.id}
              isWinner={winningOption?.id === option.id && !isPollActive}
              onVote={() => handleVote(option.id)}
              onToggleVoters={() =>
                setExpandedOption(expandedOption === option.id ? null : option.id)
              }
              showVoters={expandedOption === option.id}
              disabled={!isPollActive || isVoting}
              isPollActive={isPollActive}
              isPollExpired={!!isPollExpired}
              isChangingVote={isChangingVote}
            />
          ))}
        </div>

        {/* Footer */}
        <div className="px-4 py-2 flex items-center justify-between text-xs bg-gray-50 border-t border-gray-100 text-gray-500">
          <div className="flex items-center gap-2">
            <span>{t('poll.votesCount', { count: poll.totalVotes })}</span>
            <span>•</span>
            <span>{timestamp}</span>
          </div>
          <div className="flex items-center gap-3">
            {isPollActive && poll.expiresAt && (
              <span className={`flex items-center gap-1 ${pollColors.textMuted}`}>
                <Clock className="w-3 h-3" />
                {getTimeRemaining()}
              </span>
            )}
            {hasVoted && isPollActive && !isChangingVote && (
              <button
                onClick={handleChangeVote}
                className={`font-medium ${pollColors.accent} hover:opacity-80`}
              >
                {t('poll.changeVote')}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Edit Poll Dialog */}
      {poll && (
        <EditPollDialog
          open={showEditDialog}
          onClose={() => setShowEditDialog(false)}
          poll={poll}
          onPollUpdated={(updatedPoll) => setPoll(updatedPoll)}
        />
      )}
    </>
  );
}

interface PollOptionItemProps {
  option: PollOption;
  poll: Poll;
  isSelected: boolean;
  isWinner: boolean;
  onVote: () => void;
  onToggleVoters: () => void;
  showVoters: boolean;
  disabled: boolean;
  isPollActive: boolean;
  isPollExpired: boolean;
  isChangingVote: boolean;
}

function PollOptionItem({
  option,
  poll,
  isSelected,
  isWinner,
  onVote,
  onToggleVoters,
  showVoters,
  disabled,
  isPollActive,
  isPollExpired,
  isChangingVote,
}: PollOptionItemProps) {
  const { t } = useTranslation();
  const percentage = poll.totalVotes > 0 ? Math.round((option.voteCount / poll.totalVotes) * 100) : 0;
  const hasVoted = poll.myVote !== null && poll.myVote !== undefined;

  // When changing vote, show options as clickable (like before voting)
  const showAsVotable = isChangingVote || (!hasVoted && isPollActive);
  const isClickable = showAsVotable && !disabled;

  // Dim styling for expired polls
  const expiredStyles = isPollExpired ? 'opacity-60' : '';

  return (
    <div className={expiredStyles}>
      <button
        onClick={isClickable ? onVote : undefined}
        disabled={disabled}
        className={`w-full relative overflow-hidden rounded-lg border transition-all ${
          isSelected && !isChangingVote
            ? `${pollColors.borderColor} ring-2 ${pollColors.border} ${pollColors.bg}`
            : isWinner
              ? 'border-amber-400 bg-amber-50'
              : 'border-gray-200 hover:border-gray-300 bg-white'
        } ${isClickable ? 'cursor-pointer' : ''}`}
      >
        {/* Progress bar background - hide when changing vote */}
        {(hasVoted || !isPollActive) && !isChangingVote && (
          <div
            className={`absolute inset-0 transition-all duration-500 ${
              isSelected
                ? pollColors.progressBg
                : isWinner
                  ? 'bg-amber-200/50'
                  : 'bg-gray-100'
            }`}
            style={{ width: `${percentage}%` }}
          />
        )}

        {/* Content */}
        <div className="relative flex items-center justify-between px-3 py-2.5">
          <div className="flex items-center gap-2">
            {isSelected && !isChangingVote && <Check className={`w-4 h-4 ${pollColors.accent}`} />}
            {isWinner && !isSelected && !isChangingVote && <Trophy className="w-4 h-4 text-amber-500" />}
            <span className={`text-sm ${
              isSelected && !isChangingVote ? `font-medium ${pollColors.text}` : 'text-gray-700'
            }`}>
              {option.text}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {(hasVoted || !isPollActive) && !isChangingVote && (
              <span className={`text-sm font-medium ${
                isSelected ? pollColors.textMuted : 'text-gray-600'
              }`}>
                {poll.isAnonymous ? `${percentage}%` : option.voteCount}
              </span>
            )}
          </div>
        </div>
      </button>

      {/* Voters list (non-anonymous) */}
      {!poll.isAnonymous && option.voters && option.voters.length > 0 && (hasVoted || !isPollActive) && (
        <div className="mt-1">
          <button
            onClick={onToggleVoters}
            className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700"
          >
            <Users className="w-3 h-3" />
            {option.voteCount} {option.voteCount === 1 ? t('poll.voter') : t('poll.voters')}
          </button>

          {showVoters && (
            <div className="mt-1.5 p-2 rounded-lg bg-gray-50">
              <div className="flex flex-wrap gap-1">
                {option.voters.map((voter) => (
                  <div
                    key={voter.id}
                    className="flex items-center gap-1 px-2 py-1 rounded-full border bg-white border-gray-200"
                  >
                    <Avatar src={voter.avatarUrl} alt={voter.displayName} size="xs" />
                    <span className="text-xs text-gray-700">{voter.displayName}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
