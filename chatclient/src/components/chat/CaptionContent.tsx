import React, { useMemo } from 'react';
import { MentionCapsule } from './MentionCapsule';
import { parseMentions } from '../../utils/mentions';

interface CaptionContentProps {
  text: string;
  isSent: boolean;
  onMentionClick?: (userId: number) => void;
  className?: string;
}

/**
 * CaptionContent - Renders text with mention parsing for media captions
 * A lightweight version of MessageContent without link previews or collapse features
 */
export const CaptionContent: React.FC<CaptionContentProps> = ({
  text,
  isSent,
  onMentionClick,
  className = '',
}) => {
  const segments = useMemo(() => parseMentions(text), [text]);

  return (
    <p className={`whitespace-pre-wrap ${className}`}>
      {segments.map((segment, index) => {
        if (segment.type === 'mention' && segment.mention) {
          return (
            <MentionCapsule
              key={`mention-${index}`}
              userId={segment.mention.userId}
              displayName={segment.mention.displayName}
              avatarUrl={segment.mention.avatarUrl}
              isSent={isSent}
              onClick={onMentionClick ? () => onMentionClick(segment.mention!.userId) : undefined}
            />
          );
        }
        return <span key={`text-${index}`}>{segment.content}</span>;
      })}
    </p>
  );
};
