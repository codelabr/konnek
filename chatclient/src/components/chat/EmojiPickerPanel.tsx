import Picker from '@emoji-mart/react';
import data from '@emoji-mart/data';

interface EmojiPickerPanelProps {
  onEmojiSelect: (emoji: { native: string }) => void;
  i18n: object;
}

// emoji-mart + its emoji dataset (~620 KB) live in this module so they load as a lazy chunk
export function EmojiPickerPanel({ onEmojiSelect, i18n }: EmojiPickerPanelProps) {
  return (
    <Picker
      data={data}
      onEmojiSelect={onEmojiSelect}
      theme="light"
      set="native"
      previewPosition="none"
      skinTonePosition="search"
      maxFrequentRows={2}
      i18n={i18n}
    />
  );
}
