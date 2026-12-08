import React, { useRef, useState, useEffect, useCallback, forwardRef, useImperativeHandle } from 'react';
import { Keyboard } from 'lucide-react';
import type { User } from '../../types';
import { convertEmoticonAtCursor, type ConversionHistory } from '../../utils/emoticonUtils';

interface MentionInputProps {
  value: string;
  onChange: (value: string) => void;
  onKeyDown?: (e: React.KeyboardEvent) => void;
  onPasteFiles?: (files: File[]) => void;
  placeholder?: string;
  participants: User[];
  className?: string;
  disabled?: boolean;
  emoticonConversion?: boolean;
}

export interface MentionInputRef {
  focus: () => void;
  clear: () => void;
  insertText: (text: string) => void;
}

interface MentionSuggestion {
  query: string;
  users: User[];
  position: { top: number; left: number };
}

/**
 * MentionInput - A contenteditable input with mention capsule support
 */
export const MentionInput = forwardRef<MentionInputRef, MentionInputProps>(
  ({ value, onChange, onKeyDown, onPasteFiles, placeholder, participants, className = '', disabled, emoticonConversion = true }, ref) => {
    const editorRef = useRef<HTMLDivElement>(null);
    const [mentionSuggestion, setMentionSuggestion] = useState<MentionSuggestion | null>(null);
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [isFocused, setIsFocused] = useState(false);
    const isComposing = useRef(false);
    const lastValue = useRef(value);
    const lastEmoticonConversion = useRef<ConversionHistory | null>(null);

    // Expose methods to parent
    useImperativeHandle(ref, () => ({
      focus: () => editorRef.current?.focus(),
      clear: () => {
        if (editorRef.current) {
          editorRef.current.innerHTML = '';
          lastValue.current = '';
          onChange('');
        }
      },
      insertText: (text: string) => {
        if (editorRef.current) {
          // Ensure editor has focus before inserting text
          // execCommand only works on focused contenteditable elements
          editorRef.current.focus();
          document.execCommand('insertText', false, text);
        }
      },
    }));

    // Convert internal content to token format
    const getTokenizedContent = useCallback((): string => {
      if (!editorRef.current) return '';

      let result = '';
      const walker = document.createTreeWalker(
        editorRef.current,
        NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
        {
          acceptNode: (node) => {
            // Reject any node (text or element) inside a mention element
            if (node.parentElement?.closest('[data-mention-user-id]')) {
              return NodeFilter.FILTER_REJECT;
            }
            if (node.nodeType === Node.TEXT_NODE) {
              return NodeFilter.FILTER_ACCEPT;
            }
            if (node.nodeType === Node.ELEMENT_NODE) {
              const el = node as HTMLElement;
              // Accept mention elements
              if (el.dataset.mentionUserId) {
                return NodeFilter.FILTER_ACCEPT;
              }
              // Accept BR elements for line breaks
              if (el.tagName === 'BR') {
                return NodeFilter.FILTER_ACCEPT;
              }
              // Accept DIV elements (browsers sometimes wrap lines in divs)
              if (el.tagName === 'DIV' && el !== editorRef.current) {
                return NodeFilter.FILTER_ACCEPT;
              }
            }
            return NodeFilter.FILTER_SKIP;
          },
        }
      );

      let node;
      let lastWasDiv = false;
      while ((node = walker.nextNode())) {
        if (node.nodeType === Node.TEXT_NODE) {
          result += node.textContent || '';
          lastWasDiv = false;
        } else if (node.nodeType === Node.ELEMENT_NODE) {
          const el = node as HTMLElement;

          // Handle BR elements - convert to newline
          if (el.tagName === 'BR') {
            result += '\n';
            lastWasDiv = false;
            continue;
          }

          // Handle DIV elements - add newline before content (except first)
          if (el.tagName === 'DIV' && el !== editorRef.current) {
            // Add newline before div content if there's already content
            if (result.length > 0 && !lastWasDiv && !result.endsWith('\n')) {
              result += '\n';
            }
            lastWasDiv = true;
            continue;
          }

          // Handle mention elements
          const userId = el.dataset.mentionUserId;
          const displayName = el.dataset.mentionDisplayName;
          const avatarUrl = el.dataset.mentionAvatarUrl;
          if (userId && displayName) {
            if (avatarUrl) {
              result += `{{mention:${userId}:${displayName}:${avatarUrl}}}`;
            } else {
              result += `{{mention:${userId}:${displayName}}}`;
            }
            lastWasDiv = false;
          }
        }
      }

      return result;
    }, []);

    // Try to convert emoticons at cursor position (immediately, no space required)
    const tryEmoticonConversion = useCallback(() => {
      const selection = window.getSelection();
      if (!selection || !selection.rangeCount || !editorRef.current) return;

      const range = selection.getRangeAt(0);
      if (!range.collapsed) return;

      // Only convert in text nodes (not inside mentions)
      const textNode = range.startContainer;
      if (textNode.nodeType !== Node.TEXT_NODE) return;

      // Check if cursor is inside a mention element
      if (textNode.parentElement?.closest('[data-mention-user-id]')) return;

      const cursorPos = range.startOffset;
      const text = textNode.textContent || '';

      // Need at least 2 characters for shortest emoticon (e.g., :) )
      if (cursorPos < 2) return;

      // Get text up to cursor position
      const textBeforeCursor = text.substring(0, cursorPos);

      const result = convertEmoticonAtCursor(textBeforeCursor, textBeforeCursor.length);

      if (result.converted && result.emoji && result.originalEmoticon !== undefined && result.conversionStart !== undefined) {
        // Replace the emoticon with emoji in the text node
        const beforeEmoticon = text.substring(0, result.conversionStart);
        const afterCursor = text.substring(cursorPos);
        const newText = beforeEmoticon + result.emoji + afterCursor;

        textNode.textContent = newText;

        // Set cursor position after the emoji
        const newCursorPos = result.conversionStart + result.emoji.length;
        const newRange = document.createRange();
        newRange.setStart(textNode, newCursorPos);
        newRange.collapse(true);
        selection.removeAllRanges();
        selection.addRange(newRange);

        // Store conversion for potential undo
        lastEmoticonConversion.current = {
          position: result.conversionStart,
          originalEmoticon: result.originalEmoticon,
          emoji: result.emoji,
        };
      }
    }, []);

    // Detect @ mention at cursor position
    const detectMention = useCallback(() => {
      const selection = window.getSelection();
      if (!selection || !selection.rangeCount || !editorRef.current) {
        setMentionSuggestion(null);
        return;
      }

      const range = selection.getRangeAt(0);
      if (!range.collapsed) {
        setMentionSuggestion(null);
        return;
      }

      // Get text before cursor in current text node
      const textNode = range.startContainer;
      if (textNode.nodeType !== Node.TEXT_NODE) {
        setMentionSuggestion(null);
        return;
      }

      const textBeforeCursor = textNode.textContent?.substring(0, range.startOffset) || '';
      const lastAtIndex = textBeforeCursor.lastIndexOf('@');

      if (lastAtIndex === -1) {
        setMentionSuggestion(null);
        return;
      }

      // Check if @ is at word boundary
      if (lastAtIndex > 0 && /\S/.test(textBeforeCursor[lastAtIndex - 1])) {
        setMentionSuggestion(null);
        return;
      }

      const query = textBeforeCursor.substring(lastAtIndex + 1).toLowerCase();

      // Check for space after @ (mention completed)
      if (query.includes(' ')) {
        setMentionSuggestion(null);
        return;
      }

      // Filter participants
      const filteredUsers = participants.filter(
        (user) =>
          user.displayName.toLowerCase().includes(query) ||
          user.username.toLowerCase().includes(query)
      );

      if (filteredUsers.length === 0) {
        setMentionSuggestion(null);
        return;
      }

      // Get cursor position for dropdown (position above the @ symbol)
      const rect = range.getBoundingClientRect();
      const editorRect = editorRef.current.getBoundingClientRect();

      setMentionSuggestion({
        query,
        users: filteredUsers,
        position: {
          // Distance from cursor top to editor top (for positioning dropdown above cursor)
          top: rect.top - editorRect.top,
          left: rect.left - editorRect.left,
        },
      });
      setSelectedIndex(0);
    }, [participants]);

    // Handle input changes
    const handleInput = useCallback(() => {
      if (isComposing.current) return;

      // Try emoticon conversion first (only if enabled)
      if (emoticonConversion) {
        tryEmoticonConversion();
      }

      let content = getTokenizedContent();

      // Treat whitespace-only content as empty
      // This handles browser quirks where deleting content leaves behind <br> or empty divs
      // which getTokenizedContent() converts to newlines
      if (content.trim() === '') {
        content = '';
        // Also clean up innerHTML to ensure placeholder shows
        if (editorRef.current && editorRef.current.innerHTML !== '') {
          editorRef.current.innerHTML = '';
        }
      }

      if (content !== lastValue.current) {
        lastValue.current = content;
        onChange(content);
      }

      // Detect @ mention
      detectMention();
    }, [getTokenizedContent, onChange, tryEmoticonConversion, emoticonConversion, detectMention]);

    // Insert mention capsule
    const insertMention = useCallback((user: User) => {
      const selection = window.getSelection();
      if (!selection || !selection.rangeCount || !editorRef.current) return;

      const range = selection.getRangeAt(0);
      const textNode = range.startContainer;

      if (textNode.nodeType !== Node.TEXT_NODE) return;

      const textBeforeCursor = textNode.textContent?.substring(0, range.startOffset) || '';
      const lastAtIndex = textBeforeCursor.lastIndexOf('@');

      if (lastAtIndex === -1) return;

      // Create mention element - Teams-style subtle capsule
      const mentionEl = document.createElement('span');
      mentionEl.dataset.mentionUserId = String(user.id);
      mentionEl.dataset.mentionDisplayName = user.displayName;
      if (user.avatarUrl) {
        mentionEl.dataset.mentionAvatarUrl = user.avatarUrl;
      }
      mentionEl.contentEditable = 'false';
      mentionEl.className =
        'inline-block px-1 py-0.5 mx-0.5 bg-gray-100 rounded text-sm text-gray-600 select-none cursor-default hover:bg-gray-200 transition-colors';
      mentionEl.style.verticalAlign = 'baseline';
      mentionEl.textContent = '@' + user.displayName;

      // Delete @ and query, insert mention
      const textBefore = textNode.textContent?.substring(0, lastAtIndex) || '';
      const textAfter = textNode.textContent?.substring(range.startOffset) || '';

      // Replace text node content
      textNode.textContent = textBefore;

      // Insert mention after text node
      const parent = textNode.parentNode;
      if (parent) {
        const afterTextNode = document.createTextNode(' ' + textAfter);
        parent.insertBefore(mentionEl, textNode.nextSibling);
        parent.insertBefore(afterTextNode, mentionEl.nextSibling);

        // Set cursor after mention
        const newRange = document.createRange();
        newRange.setStart(afterTextNode, 1);
        newRange.collapse(true);
        selection.removeAllRanges();
        selection.addRange(newRange);
      }

      setMentionSuggestion(null);
      setSelectedIndex(0);

      // Trigger change
      handleInput();
    }, [handleInput]);

    // Handle keyboard events
    const handleKeyDown = useCallback(
      (e: React.KeyboardEvent) => {
        // Handle mention dropdown navigation
        if (mentionSuggestion && mentionSuggestion.users.length > 0) {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setSelectedIndex((prev) =>
              prev < mentionSuggestion.users.length - 1 ? prev + 1 : prev
            );
            return;
          }
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            setSelectedIndex((prev) => (prev > 0 ? prev - 1 : 0));
            return;
          }
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            insertMention(mentionSuggestion.users[selectedIndex]);
            return;
          }
          if (e.key === 'Escape') {
            e.preventDefault();
            setMentionSuggestion(null);
            return;
          }
        }

        // Handle atomic deletion of mentions
        if (e.key === 'Backspace' || e.key === 'Delete') {
          const selection = window.getSelection();
          if (selection && selection.rangeCount > 0) {
            const range = selection.getRangeAt(0);

            if (range.collapsed) {
              // Check if cursor is right after a mention (for backspace)
              if (e.key === 'Backspace') {
                const prevSibling = range.startContainer.nodeType === Node.TEXT_NODE
                  ? (range.startOffset === 0 ? range.startContainer.previousSibling : null)
                  : (range.startContainer as Element).childNodes[range.startOffset - 1];

                if (prevSibling && (prevSibling as HTMLElement).dataset?.mentionUserId) {
                  e.preventDefault();
                  prevSibling.parentNode?.removeChild(prevSibling);
                  handleInput();
                  return;
                }
              }

              // Check if cursor is right before a mention (for delete)
              if (e.key === 'Delete') {
                const nextSibling = range.startContainer.nodeType === Node.TEXT_NODE
                  ? (range.startOffset === (range.startContainer.textContent?.length || 0) ? range.startContainer.nextSibling : null)
                  : (range.startContainer as Element).childNodes[range.startOffset];

                if (nextSibling && (nextSibling as HTMLElement).dataset?.mentionUserId) {
                  e.preventDefault();
                  nextSibling.parentNode?.removeChild(nextSibling);
                  handleInput();
                  return;
                }
              }
            }
          }
        }

        // Handle atomic navigation over mentions
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          const selection = window.getSelection();
          if (selection && selection.rangeCount > 0) {
            const range = selection.getRangeAt(0);

            if (range.collapsed) {
              if (e.key === 'ArrowLeft') {
                const prevSibling = range.startContainer.nodeType === Node.TEXT_NODE
                  ? (range.startOffset === 0 ? range.startContainer.previousSibling : null)
                  : (range.startContainer as Element).childNodes[range.startOffset - 1];

                if (prevSibling && (prevSibling as HTMLElement).dataset?.mentionUserId) {
                  e.preventDefault();
                  const newRange = document.createRange();
                  const beforeMention = prevSibling.previousSibling;
                  if (beforeMention) {
                    newRange.setStartAfter(beforeMention);
                  } else {
                    newRange.setStartBefore(prevSibling);
                  }
                  newRange.collapse(true);
                  selection.removeAllRanges();
                  selection.addRange(newRange);
                  return;
                }
              }

              if (e.key === 'ArrowRight') {
                const nextSibling = range.startContainer.nodeType === Node.TEXT_NODE
                  ? (range.startOffset === (range.startContainer.textContent?.length || 0) ? range.startContainer.nextSibling : null)
                  : (range.startContainer as Element).childNodes[range.startOffset];

                if (nextSibling && (nextSibling as HTMLElement).dataset?.mentionUserId) {
                  e.preventDefault();
                  const newRange = document.createRange();
                  newRange.setStartAfter(nextSibling);
                  newRange.collapse(true);
                  selection.removeAllRanges();
                  selection.addRange(newRange);
                  return;
                }
              }
            }
          }
        }

        // Pass through to parent handler
        onKeyDown?.(e);
      },
      [mentionSuggestion, selectedIndex, insertMention, handleInput, onKeyDown]
    );

    // Handle paste - extract files/images and strip formatting from text
    const handlePaste = useCallback((e: React.ClipboardEvent) => {
      const clipboardData = e.clipboardData;
      const files: File[] = [];

      // Check for files in clipboard (images, videos, files)
      if (clipboardData.files && clipboardData.files.length > 0) {
        for (let i = 0; i < clipboardData.files.length; i++) {
          files.push(clipboardData.files[i]);
        }
      }

      // Also check clipboard items for images (e.g., screenshots)
      if (clipboardData.items) {
        for (let i = 0; i < clipboardData.items.length; i++) {
          const item = clipboardData.items[i];
          // Check if it's a file type (image, video, etc.)
          if (item.kind === 'file') {
            const file = item.getAsFile();
            if (file && !files.some(f => f.name === file.name && f.size === file.size)) {
              files.push(file);
            }
          }
        }
      }

      // If we have files, pass them to the handler
      if (files.length > 0 && onPasteFiles) {
        onPasteFiles(files);
      }

      // Also handle text paste (for both text-only and mixed content)
      const text = clipboardData.getData('text/plain');
      if (text) {
        e.preventDefault();
        document.execCommand('insertText', false, text);
      } else if (files.length > 0) {
        // If only files (no text), prevent default to avoid browser inserting image
        e.preventDefault();
      }
    }, [onPasteFiles]);

    // Sync external value changes
    useEffect(() => {
      if (!editorRef.current || value === lastValue.current) return;

      // Sync when value is cleared externally
      if (value === '') {
        if (editorRef.current.innerHTML !== '') {
          editorRef.current.innerHTML = '';
        }
        lastValue.current = '';
      }
    }, [value]);

    // Handle click/mousedown on wrapper to focus editor
    const handleFocusEditor = useCallback(() => {
      if (!disabled && editorRef.current) {
        editorRef.current.focus();
      }
    }, [disabled]);

    return (
      <div
        className={`relative flex-1 cursor-text bg-slate-50 rounded-r-lg transition-shadow duration-200 ${
          isFocused ? 'shadow-md' : ''
        }`}
        onClick={handleFocusEditor}
        onMouseDown={handleFocusEditor}
      >
        {/* Animated left border accent on focus - sharp corners */}
        <div
          className={`absolute left-0 top-0 bottom-0 bg-brand-500 transition-all duration-200 ease-out ${
            isFocused ? 'w-[3px]' : 'w-0'
          }`}
        />

        {/* Custom placeholder with keyboard icon - stays visible until typing */}
        {!value && (
          <div className={`absolute inset-0 flex items-start px-4 py-3 pointer-events-none transition-opacity duration-150 ${
            isFocused ? 'opacity-50' : 'opacity-100'
          }`}>
            <div className="flex items-center gap-2 text-gray-400">
              <Keyboard className="w-4 h-4 flex-shrink-0" />
              <span>{placeholder}</span>
            </div>
          </div>
        )}

        <div
          ref={editorRef}
          contentEditable={!disabled}
          role="textbox"
          aria-multiline="true"
          data-testid="message-input"
          onInput={handleInput}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          onCompositionStart={() => { isComposing.current = true; }}
          onCompositionEnd={() => {
            isComposing.current = false;
            handleInput();
          }}
          onMouseDown={(e) => {
            e.stopPropagation();
            // Ensure focus is set programmatically on mousedown for immediate response
            editorRef.current?.focus();
          }}
          onClick={(e) => e.stopPropagation()}
          className={`min-h-[60px] max-h-[150px] overflow-y-auto px-4 py-3 focus:outline-none text-gray-800 bg-transparent ${className}`}
          style={{
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}
        />

        {/* Mention suggestions dropdown - Teams-style compact, positioned at cursor */}
        {mentionSuggestion && mentionSuggestion.users.length > 0 && (
          <div
            className="absolute bg-white border border-gray-200 rounded-lg shadow-lg py-1 z-50 max-h-48 overflow-y-auto min-w-[200px]"
            style={{
              top: mentionSuggestion.position.top,
              left: Math.max(0, mentionSuggestion.position.left),
              transform: 'translateY(-100%)',
              marginTop: '-8px',
            }}
          >
            {mentionSuggestion.users.map((user, index) => (
              <button
                key={user.id}
                onClick={() => insertMention(user)}
                className={`w-full flex items-center gap-2 px-3 py-1.5 text-sm hover:bg-gray-50 transition-colors ${
                  index === selectedIndex ? 'bg-gray-100' : ''
                }`}
              >
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.displayName}
                    className="w-6 h-6 rounded-full object-cover flex-shrink-0"
                  />
                ) : (
                  <div className="w-6 h-6 rounded-full bg-brand-500 flex items-center justify-center text-white text-xs font-medium flex-shrink-0">
                    {user.displayName.charAt(0).toUpperCase()}
                  </div>
                )}
                <span className="text-gray-700 truncate">{user.displayName}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }
);

MentionInput.displayName = 'MentionInput';
