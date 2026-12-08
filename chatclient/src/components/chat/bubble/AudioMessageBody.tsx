import { AudioMessage } from '../AudioMessage';
import { AudioVisualizerBackground } from '../AudioVisualizerBackground';
import { CaptionContent } from '../CaptionContent';
import type { Message } from '../../../types';

interface AudioMessageBodyProps {
  message: Message;
  isSent: boolean;
  fontSizeClass: string;
  analyserNode: AnalyserNode | null;
  isPlaying: boolean;
  onAudioStateChange: (state: { analyserNode: AnalyserNode | null; isPlaying: boolean }) => void;
  onMentionClick: (userId: number) => void;
}

/** Content of an AUDIO (voice message) bubble: player over a live visualizer, plus optional caption. */
export function AudioMessageBody({
  message,
  isSent,
  fontSizeClass,
  analyserNode,
  isPlaying,
  onAudioStateChange,
  onMentionClick,
}: AudioMessageBodyProps) {
  return (
    <div className={`relative ${message.content?.text ? '' : 'pr-16'}`}>
      {/* Audio visualizer background */}
      <AudioVisualizerBackground
        analyserNode={analyserNode}
        isPlaying={isPlaying}
        isSent={isSent}
      />
      {/* Audio player */}
      <div className="relative z-10">
        <AudioMessage
          mediaId={message.media?.id || message.content?.mediaId}
          duration={message.content?.duration || 0}
          mimeType={message.content?.mimeType}
          isSent={isSent}
          onAudioStateChange={onAudioStateChange}
        />
        {message.content?.text && (
          <CaptionContent
            text={message.content.text}
            isSent={isSent}
            onMentionClick={onMentionClick}
            className={`${fontSizeClass} mt-2`}
          />
        )}
      </div>
    </div>
  );
}
