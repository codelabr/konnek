/**
 * Emoticon to Emoji conversion utilities
 * Supports real-time conversion with undo capability
 */

// Comprehensive emoticon mapping (case-insensitive keys will be handled in lookup)
const EMOTICON_MAP: Record<string, string> = {
  // Basic smileys
  ':)': '😊',
  ':-)': '😊',
  ':]': '😊',
  ':-]': '😊',
  '(:': '😊',
  '(-:': '😊',

  // Sad
  ':(': '😞',
  ':-(': '😞',
  ':[': '😞',
  ':-[': '😞',
  '):': '😞',
  ')-:': '😞',

  // Big smile / laugh
  ':d': '😄',
  ':-d': '😄',
  'xd': '😆',
  'xdd': '😆',

  // Wink
  ';)': '😉',
  ';-)': '😉',

  // Tongue out
  ':p': '😛',
  ':-p': '😛',
  ':b': '😛',
  ':-b': '😛',

  // Cool / sunglasses
  'b)': '😎',
  'b-)': '😎',
  '8)': '😎',
  '8-)': '😎',

  // Surprised
  ':o': '😮',
  ':-o': '😮',
  ':0': '😮',
  ':-0': '😮',

  // Hearts
  '<3': '❤️',
  '</3': '💔',
  '<\\3': '💔',

  // Crying
  ":'(": '😢',
  ":'-(": '😢',
  ':\')': '🥲',
  ':\'-)': '🥲',

  // Angry
  '>:(': '😠',
  '>:-(': '😠',
  'd:<': '😠',

  // Skeptical / unsure
  ':/': '😕',
  ':-/': '😕',
  ':\\': '😕',
  ':-\\': '😕',

  // Neutral
  ':|': '😐',
  ':-|': '😐',

  // Kiss
  ':*': '😘',
  ':-*': '😘',

  // Angel
  'o:)': '😇',
  'o:-)': '😇',
  '0:)': '😇',
  '0:-)': '😇',

  // Devil
  '>:)': '😈',
  '>:-)': '😈',

  // Embarrassed / flushed
  ':$': '😳',
  ':-$': '😳',

  // Thinking
  ':?': '🤔',
  ':-?': '🤔',

  // Sick / disgusted
  ':s': '😖',
  ':-s': '😖',

  // Zipped lips
  ':x': '🤐',
  ':-x': '🤐',

  // Crazy
  '%-)': '🤪',
  '%)': '🤪',

  // Sleeping
  '(-_-)': '😴',
  '(-.-)'  : '😴',

  // Shrug
  '¯\\_(ツ)_/¯': '🤷',

  // Thumbs
  '(y)': '👍',
  '(n)': '👎',

  // Star
  '(*)': '⭐',

  // Check / X
  '(/)': '✓',
  '(x)': '✗',
};

// Get all emoticons sorted by length (longest first for proper matching)
const EMOTICONS_BY_LENGTH = Object.keys(EMOTICON_MAP).sort((a, b) => b.length - a.length);

// Maximum emoticon length (for optimization)
const MAX_EMOTICON_LENGTH = Math.max(...EMOTICONS_BY_LENGTH.map(e => e.length));

/**
 * Check if position is inside a code block or inline code
 */
function isInsideCode(text: string, position: number): boolean {
  const beforeCursor = text.substring(0, position);

  // Check for inline code (backticks)
  const backtickCount = (beforeCursor.match(/`/g) || []).length;
  if (backtickCount % 2 === 1) {
    return true; // Inside inline code
  }

  // Check for code blocks (triple backticks)
  const codeBlockStarts = (beforeCursor.match(/```/g) || []).length;
  const codeBlockEndsBeforeCursor = (beforeCursor.match(/```[\s\S]*?```/g) || []).length;

  // If we have an odd number of ``` before cursor (not counting complete blocks)
  const openCodeBlocks = codeBlockStarts - (codeBlockEndsBeforeCursor * 2);
  if (openCodeBlocks > 0 && openCodeBlocks % 2 === 1) {
    return true;
  }

  return false;
}

/**
 * Check if position is inside a URL
 */
function isInsideUrl(text: string, position: number): boolean {
  // Simple URL pattern detection
  const urlPattern = /https?:\/\/[^\s]*/gi;
  let match;

  while ((match = urlPattern.exec(text)) !== null) {
    const urlStart = match.index;
    const urlEnd = urlStart + match[0].length;

    if (position > urlStart && position <= urlEnd) {
      return true;
    }
  }

  return false;
}

/**
 * Check if the emoticon is at a valid boundary (not part of a word)
 */
function isAtValidBoundary(text: string, emoticonStart: number, _emoticonEnd: number): boolean {
  // Check character before emoticon (should be start of string, space, or newline)
  if (emoticonStart > 0) {
    const charBefore = text[emoticonStart - 1];
    // Allow emoticons after spaces, newlines, or certain punctuation
    if (!/[\s\n\r.,!?;:()[\]{}]/.test(charBefore)) {
      return false;
    }
  }

  return true;
}

export interface ConversionResult {
  converted: boolean;
  newText: string;
  newCursorPosition: number;
  originalEmoticon?: string;
  emoji?: string;
  conversionStart?: number;
}

export interface ConversionHistory {
  position: number;
  originalEmoticon: string;
  emoji: string;
}

/**
 * Attempt to convert an emoticon at the current cursor position
 * @param text Current text content
 * @param cursorPosition Current cursor position
 * @returns Conversion result with new text and cursor position
 */
export function convertEmoticonAtCursor(
  text: string,
  cursorPosition: number
): ConversionResult {
  // Don't convert if inside code or URL
  if (isInsideCode(text, cursorPosition) || isInsideUrl(text, cursorPosition)) {
    return { converted: false, newText: text, newCursorPosition: cursorPosition };
  }

  // Look backwards from cursor to find potential emoticon
  const searchStart = Math.max(0, cursorPosition - MAX_EMOTICON_LENGTH);
  const searchText = text.substring(searchStart, cursorPosition).toLowerCase();

  // Try to match emoticons (longest first)
  for (const emoticon of EMOTICONS_BY_LENGTH) {
    if (searchText.endsWith(emoticon.toLowerCase())) {
      const emoticonStart = cursorPosition - emoticon.length;

      // Verify boundary
      if (!isAtValidBoundary(text, emoticonStart, cursorPosition)) {
        continue;
      }

      // Get the actual emoticon text (preserving original case for history)
      const originalEmoticon = text.substring(emoticonStart, cursorPosition);
      const emoji = EMOTICON_MAP[emoticon.toLowerCase()];

      // Build new text
      const newText = text.substring(0, emoticonStart) + emoji + text.substring(cursorPosition);
      const newCursorPosition = emoticonStart + emoji.length;

      return {
        converted: true,
        newText,
        newCursorPosition,
        originalEmoticon,
        emoji,
        conversionStart: emoticonStart,
      };
    }
  }

  return { converted: false, newText: text, newCursorPosition: cursorPosition };
}
