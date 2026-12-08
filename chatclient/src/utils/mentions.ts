// Mention tokens: {{mention:userId:displayName[:avatarUrl]}}
export interface MentionData {
  userId: number;
  displayName: string;
  avatarUrl?: string;
}

export interface TextSegment {
  type: 'text' | 'mention';
  content: string;
  mention?: MentionData;
}

/**
 * Parse mention tokens from text and return segments for rendering
 * Token format: {{mention:userId:displayName:avatarUrl}}
 */
export function parseMentions(text: string): TextSegment[] {
  const mentionRegex = /\{\{mention:(\d+):([^:}]+)(?::([^}]*))?\}\}/g;
  const segments: TextSegment[] = [];
  let lastIndex = 0;
  let match;

  while ((match = mentionRegex.exec(text)) !== null) {
    // Add text before mention
    if (match.index > lastIndex) {
      segments.push({
        type: 'text',
        content: text.substring(lastIndex, match.index),
      });
    }

    // Add mention
    segments.push({
      type: 'mention',
      content: match[0],
      mention: {
        userId: parseInt(match[1], 10),
        displayName: match[2],
        avatarUrl: match[3] || undefined,
      },
    });

    lastIndex = match.index + match[0].length;
  }

  // Add remaining text
  if (lastIndex < text.length) {
    segments.push({
      type: 'text',
      content: text.substring(lastIndex),
    });
  }

  return segments;
}


/**
 * Convert mention tokens to plain text for display (fallback)
 */
export function mentionsToPlainText(text: string): string {
  return text.replace(/\{\{mention:\d+:([^:}]+)(?::[^}]*)?\}\}/g, '@$1');
}
