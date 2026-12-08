/**
 * Utility functions for emoji detection and sizing
 */

// Comprehensive emoji regex pattern that matches most Unicode emojis
// This pattern handles:
// 1. Regional indicator pairs (flags)
// 2. ZWJ sequences (family, profession, etc.)
// 3. Skin tone modifiers
// 4. Keycap sequences (0-9, *, #)
// 5. Standard emojis with optional variation selector
//
// Using Emoji_Presentation and Extended_Pictographic to exclude ASCII characters
// that have emoji variants (like digits 0-9, #, *)
const emojiRegex = /\p{RI}\p{RI}|(?:\p{Emoji_Presentation}|\p{Extended_Pictographic})(?:\p{Emoji_Modifier})?(?:\uFE0F)?(?:\u20E3)?(?:\u200D(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}|\p{Emoji})(?:\p{Emoji_Modifier})?(?:\uFE0F)?(?:\u20E3)?)*/gu;

/**
 * Check if a string contains only emojis (and optional whitespace)
 * @param text The text to check
 * @returns true if text contains only emojis and whitespace
 */
export function isEmojiOnly(text: string): boolean {
  // Remove all emojis from the text
  const withoutEmojis = text.replace(emojiRegex, '');
  // Check if remaining text is only whitespace
  return withoutEmojis.trim().length === 0 && countEmojis(text) > 0;
}

/**
 * Count the number of emojis in a string
 * @param text The text to count emojis in
 * @returns The number of emojis found
 */
export function countEmojis(text: string): number {
  const matches = text.match(emojiRegex);
  return matches ? matches.length : 0;
}

/**
 * Emoji size tiers based on count
 */
export type EmojiSizeTier = 'xl' | 'lg' | 'md' | 'normal';

/**
 * Get the appropriate size tier for emoji-only messages
 * @param emojiCount Number of emojis in the message
 * @returns The size tier to apply
 */
export function getEmojiSizeTier(emojiCount: number): EmojiSizeTier {
  if (emojiCount === 1) return 'xl';
  if (emojiCount >= 2 && emojiCount <= 3) return 'lg';
  if (emojiCount >= 4 && emojiCount <= 6) return 'md';
  return 'normal';
}

/**
 * Get CSS classes for emoji sizing
 * @param tier The size tier
 * @returns Tailwind CSS classes for the size
 */
export function getEmojiSizeClasses(tier: EmojiSizeTier): string {
  switch (tier) {
    case 'xl':
      return 'text-5xl leading-tight'; // ~48px
    case 'lg':
      return 'text-4xl leading-tight'; // ~36px
    case 'md':
      return 'text-2xl leading-snug'; // ~28px
    case 'normal':
    default:
      return 'text-base leading-relaxed'; // 16px (default)
  }
}

/**
 * Analyze text and return emoji display info
 * @param text The message text to analyze
 * @returns Object with isEmojiOnly flag, count, tier, and CSS classes
 */
export function analyzeEmojiContent(text: string): {
  isEmojiOnly: boolean;
  count: number;
  tier: EmojiSizeTier;
  sizeClasses: string;
} {
  const emojiOnly = isEmojiOnly(text);
  const count = countEmojis(text);
  const tier = emojiOnly ? getEmojiSizeTier(count) : 'normal';
  const sizeClasses = getEmojiSizeClasses(tier);

  return {
    isEmojiOnly: emojiOnly,
    count,
    tier,
    sizeClasses,
  };
}

/**
 * Emoji animation categories
 */
export type EmojiCategory =
  | 'happy'
  | 'sad'
  | 'angry'
  | 'love'
  | 'surprised'
  | 'thinking'
  | 'celebration'
  | 'hands'
  | 'animals'
  | 'food'
  | 'nature'
  | 'default';

// Category emoji mappings
const happyEmojis = new Set([
  '😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂', '🙂', '😊', '😇', '🥰', '😍',
  '🤩', '😘', '😗', '☺️', '😚', '😙', '🥲', '😋', '😛', '😜', '🤪', '😝', '🤗',
  '😸', '😹', '😺', '😻', '🥳', '😎', '🤠', '🤡', '🫠', '🫡', '🫢', '🫣', '🤭',
  '😏', '😌', '🤤', '🙃', '😉',
  // People emojis (smiling/friendly)
  '🧑', '👨', '👩', '👧', '👦', '🧒', '👶', '👴', '👵', '🧓', '👤', '👥',
  '👨‍👩‍👦', '👨‍👩‍👧', '👨‍👩‍👧‍👦', '👨‍👩‍👦‍👦', '👨‍👩‍👧‍👧', '👩‍👩‍👦', '👩‍👩‍👧',
  '👨‍👨‍👦', '👨‍👨‍👧', '👪', '🧑‍🤝‍🧑', '👫', '👬', '👭', '💏', '💑',
  '🧔', '👱', '👳', '👲', '🧕', '👮', '👷', '💂', '🕵️', '👩‍⚕️', '👨‍⚕️',
  '👩‍🎓', '👨‍🎓', '👩‍🏫', '👨‍🏫', '👩‍⚖️', '👨‍⚖️', '👩‍🌾', '👨‍🌾',
  '👩‍🍳', '👨‍🍳', '👩‍🔧', '👨‍🔧', '👩‍🏭', '👨‍🏭', '👩‍💼', '👨‍💼',
  '👩‍🔬', '👨‍🔬', '👩‍💻', '👨‍💻', '👩‍🎤', '👨‍🎤', '👩‍🎨', '👨‍🎨',
  '👩‍✈️', '👨‍✈️', '👩‍🚀', '👨‍🚀', '👩‍🚒', '👨‍🚒', '🧙', '🧚', '🧛', '🧜',
  '🧝', '🧞', '🧟', '🦸', '🦹', '🤴', '👸', '🤵', '👰', '🎅', '🤶', '🧑‍🎄',
]);

const sadEmojis = new Set([
  '😢', '😭', '😿', '😞', '😔', '😟', '😕', '🙁', '☹️', '😣', '😖', '😫', '😩',
  '🥺', '😪', '😥', '😰', '😓', '🫤', '😮‍💨', '🥱', '😴', '💔', '🖤', '🤕', '🤒',
  '😷', '🤧', '🥀',
]);

const angryEmojis = new Set([
  '😡', '😠', '🤬', '😤', '👿', '💢', '💥', '🔥', '😾', '👺', '👹', '🤯',
  '😈', '💀', '☠️', '🫨',
]);

const loveEmojis = new Set([
  '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💕', '💞', '💓',
  '💗', '💖', '💘', '💝', '💟', '❣️', '💌', '😍', '🥰', '😘', '😻', '💑',
  '👩‍❤️‍👨', '👨‍❤️‍👨', '👩‍❤️‍👩', '💏', '🫶', '🥹', '🫀', '♥️', '💋', '😽',
]);

const surprisedEmojis = new Set([
  '😮', '😯', '😲', '😱', '🤯', '😳', '🥴', '😵', '😵‍💫', '🫨', '🙀', '😨',
  '😧', '😦', '❗', '❕', '‼️', '⁉️', '❓', '❔', '🫢', '😬', '🤐', '😶',
]);

const thinkingEmojis = new Set([
  '🤔', '🧐', '💭', '💬', '🗯️', '🗨️', '❓', '❔', '🔍', '🔎', '🧠', '💡',
  '📝', '✏️', '🤨', '🫤', '😐', '😑', '😶', '🤫',
]);

const celebrationEmojis = new Set([
  '🎉', '🎊', '✨', '🥳', '🏆', '🥇', '🥈', '🥉', '🎖️', '🏅', '🎗️', '🎁',
  '🎀', '🎈', '🪅', '🎆', '🎇', '🪩', '🎄', '🎃', '🎂', '🍰', '🧁', '💐',
  '🌸', '🌺', '🌹', '🌷', '🎵', '🎶', '🎤', '🎸', '🥂', '🍾', '🫧', '💫',
  '⭐', '🌟', '✴️', '💯', '🏁', '🎯',
]);

const handsEmojis = new Set([
  '👍', '👎', '👏', '🙌', '👐', '🤲', '🤝', '🙏', '✌️', '🤞', '🤟', '🤘',
  '🤙', '👈', '👉', '👆', '👇', '☝️', '✋', '🤚', '🖐️', '🖖', '👋', '🤏',
  '✍️', '🦶', '🦵', '🤳', '💪', '🦾', '🖕', '✊', '👊', '🤛', '🤜', '👌',
  '🫰', '🫱', '🫲', '🫳', '🫴', '🫵', '🫶', '🫷', '🫸', '💅', '🤌',
]);

const animalsEmojis = new Set([
  '🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐻‍❄️', '🐨', '🐯', '🦁',
  '🐮', '🐷', '🐸', '🐵', '🙈', '🙉', '🙊', '🐔', '🐧', '🐦', '🐤', '🦆',
  '🦅', '🦉', '🦇', '🐺', '🐗', '🐴', '🦄', '🐝', '🐛', '🦋', '🐌', '🐞',
  '🐜', '🦟', '🦗', '🕷️', '🐢', '🐍', '🦎', '🦖', '🦕', '🐙', '🦑', '🦐',
  '🦞', '🦀', '🐡', '🐠', '🐟', '🐬', '🐳', '🐋', '🦈', '🐊', '🐅', '🐆',
  '🦓', '🦍', '🦧', '🐘', '🦣', '🦛', '🦏', '🐪', '🐫', '🦒', '🦘', '🦬',
  '🐃', '🐂', '🐄', '🐎', '🐖', '🐏', '🐑', '🦙', '🐐', '🦌', '🐕', '🐩',
  '🦮', '🐕‍🦺', '🐈', '🐈‍⬛', '🪶', '🐓', '🦃', '🦤', '🦚', '🦜', '🦢', '🦩',
  '🕊️', '🐇', '🦝', '🦨', '🦡', '🦫', '🦦', '🦥', '🐁', '🐀', '🐿️', '🦔',
]);

const foodEmojis = new Set([
  '🍕', '🍔', '🍟', '🌭', '🍿', '🧂', '🥓', '🥚', '🍳', '🧇', '🥞', '🧈',
  '🍞', '🥐', '🥨', '🧀', '🥗', '🥙', '🥪', '🌮', '🌯', '🫔', '🥫', '🍝',
  '🍜', '🍲', '🍛', '🍣', '🍱', '🥟', '🦪', '🍤', '🍙', '🍚', '🍘', '🍥',
  '🥠', '🥮', '🍢', '🍡', '🍧', '🍨', '🍦', '🥧', '🧁', '🍰', '🎂', '🍮',
  '🍭', '🍬', '🍫', '🍩', '🍪', '🌰', '🥜', '🍯', '🥛', '🫖', '☕', '🍵',
  '🧃', '🥤', '🧋', '🍶', '🍺', '🍻', '🥂', '🍷', '🥃', '🍸', '🍹', '🧉',
  '🍾', '🧊', '🥄', '🍴', '🍽️', '🥣', '🥡', '🥢', '🧆', '🥘', '🫕', '🍄',
  '🫑', '🥒', '🥬', '🥦', '🧄', '🧅', '🥕', '🌽', '🌶️', '🫛', '🫚', '🍅',
  '🫒', '🍆', '🥑', '🥝', '🍇', '🍈', '🍉', '🍊', '🍋', '🍌', '🍍', '🥭',
  '🍎', '🍏', '🍐', '🍑', '🍒', '🍓', '🫐', '🥥',
]);

const natureEmojis = new Set([
  '🌸', '🌺', '🌹', '🥀', '🌷', '🌻', '🌼', '💐', '🪷', '🪻', '🌾', '🌱',
  '🪴', '🌲', '🌳', '🌴', '🌵', '🎋', '🎍', '🍀', '☘️', '🍃', '🍂', '🍁',
  '🌿', '🪹', '🪺', '🌎', '🌍', '🌏', '🌕', '🌖', '🌗', '🌘', '🌑', '🌒',
  '🌓', '🌔', '🌙', '🌚', '🌛', '🌜', '☀️', '🌝', '🌞', '⭐', '🌟', '🌠',
  '☁️', '⛅', '🌤️', '🌥️', '🌦️', '🌧️', '⛈️', '🌩️', '🌨️', '❄️', '☃️', '⛄',
  '🌬️', '💨', '🌪️', '🌫️', '🌊', '💧', '💦', '☔', '🔥', '✨', '🌈', '⚡',
]);

// Base characters for people/family emojis (used for ZWJ sequence detection)
const peopleBaseChars = new Set([
  '👨', '👩', '🧑', '👦', '👧', '🧒', '👶', '👴', '👵', '🧓', '👤', '👥', '👪',
]);

/**
 * Get the animation category for a given emoji
 * @param emoji The emoji character to categorize
 * @returns The category for animation purposes
 */
export function getEmojiCategory(emoji: string): EmojiCategory {
  // Normalize emoji (remove variation selectors)
  const normalizedEmoji = emoji.replace(/\uFE0F/g, '');

  // Check direct matches first
  if (happyEmojis.has(emoji) || happyEmojis.has(normalizedEmoji)) return 'happy';
  if (sadEmojis.has(emoji) || sadEmojis.has(normalizedEmoji)) return 'sad';
  if (angryEmojis.has(emoji) || angryEmojis.has(normalizedEmoji)) return 'angry';
  if (loveEmojis.has(emoji) || loveEmojis.has(normalizedEmoji)) return 'love';
  if (surprisedEmojis.has(emoji) || surprisedEmojis.has(normalizedEmoji)) return 'surprised';
  if (thinkingEmojis.has(emoji) || thinkingEmojis.has(normalizedEmoji)) return 'thinking';
  if (celebrationEmojis.has(emoji) || celebrationEmojis.has(normalizedEmoji)) return 'celebration';
  if (handsEmojis.has(emoji) || handsEmojis.has(normalizedEmoji)) return 'hands';
  if (animalsEmojis.has(emoji) || animalsEmojis.has(normalizedEmoji)) return 'animals';
  if (foodEmojis.has(emoji) || foodEmojis.has(normalizedEmoji)) return 'food';
  if (natureEmojis.has(emoji) || natureEmojis.has(normalizedEmoji)) return 'nature';

  // Check for ZWJ sequences (family emojis, profession emojis, etc.)
  // These start with people base characters and contain ZWJ (\u200D)
  if (emoji.includes('\u200D')) {
    const firstChar = [...emoji][0]; // Get first character (handles surrogate pairs)
    if (peopleBaseChars.has(firstChar)) return 'happy';
  }

  // Check if it's a people emoji by first character (for skin tone variants)
  const firstChar = [...emoji][0];
  if (peopleBaseChars.has(firstChar)) return 'happy';

  return 'default';
}

/**
 * Extract the first emoji from a string
 * @param text The text to extract from
 * @returns The first emoji found, or null
 */
export function extractFirstEmoji(text: string): string | null {
  const matches = text.match(emojiRegex);
  return matches ? matches[0] : null;
}
