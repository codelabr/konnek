import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { getEmojiCategory, extractFirstEmoji, type EmojiCategory } from '../../../utils/emojiUtils';
import { useReducedMotion } from '../../../hooks/useReducedMotion';
import { useSettingsStore } from '../../../store/settingsStore';
import { ParticleCanvas } from './ParticleCanvas';
import './animations.css';

interface AnimatedEmojiProps {
  /** The emoji text (should be a single emoji) */
  emoji: string;
  /** Whether this is the newest message (for auto-play) */
  isNewest: boolean;
  /** Unique message ID for tracking */
  messageId: number;
}

type AnimationState = 'idle' | 'click-effect' | 'animating' | 'paused';

// Track the newest animated message globally to ensure only one auto-plays
let currentNewestMessageId: number | null = null;

// Emoji sizing
const EMOJI_SIZE = 64; // px - the emoji display size
const CONTAINER_SIZE = 72; // px - slightly larger than emoji for breathing room

export function AnimatedEmoji({ emoji, isNewest, messageId }: AnimatedEmojiProps) {
  const prefersReducedMotion = useReducedMotion();
  const emojiAnimationsEnabled = useSettingsStore((state) => state.synced.emojiAnimations);

  const [animationState, setAnimationState] = useState<AnimationState>('idle');
  const [hasAutoPlayed, setHasAutoPlayed] = useState(false);
  const [isBurstActive, setIsBurstActive] = useState(false); // Track click burst effect
  const [emojiPosition, setEmojiPosition] = useState<{ x: number; y: number } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const emojiRef = useRef<HTMLSpanElement>(null);
  const animationTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const clickEffectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const burstTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Extract the first emoji and get its category
  const extractedEmoji = useMemo(() => extractFirstEmoji(emoji), [emoji]);
  const category: EmojiCategory = useMemo(
    () => (extractedEmoji ? getEmojiCategory(extractedEmoji) : 'default'),
    [extractedEmoji]
  );

  // Check if animations should be disabled
  const shouldAnimate = emojiAnimationsEnabled && !prefersReducedMotion;

  // Get animation class based on category
  const getAnimationClass = useCallback((cat: EmojiCategory): string => {
    return `emoji-animate-${cat}`;
  }, []);

  // Update emoji position for portal rendering
  const updateEmojiPosition = useCallback(() => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setEmojiPosition({
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      });
    }
  }, []);

  // Start the main animation
  const startAnimation = useCallback(() => {
    updateEmojiPosition();
    setAnimationState('animating');

    // Animation duration: 4-5 seconds based on category
    const duration = category === 'sad' || category === 'thinking' || category === 'nature' || category === 'animals'
      ? 4500
      : 4000;

    animationTimeoutRef.current = setTimeout(() => {
      setAnimationState('idle');
      setEmojiPosition(null);
    }, duration);
  }, [category, updateEmojiPosition]);

  // Handle click to replay animation with DRAMATIC burst effect
  const handleClick = useCallback(() => {
    if (!shouldAnimate) return;

    // If burst is already active, don't restart
    if (isBurstActive) return;

    // Clear any existing timeouts
    if (animationTimeoutRef.current) {
      clearTimeout(animationTimeoutRef.current);
    }
    if (clickEffectTimeoutRef.current) {
      clearTimeout(clickEffectTimeoutRef.current);
    }
    if (burstTimeoutRef.current) {
      clearTimeout(burstTimeoutRef.current);
    }

    // Update emoji position for the portal
    updateEmojiPosition();

    // Start burst effect
    setIsBurstActive(true);
    setAnimationState('click-effect');

    // After 500ms, start main animation (burst continues)
    clickEffectTimeoutRef.current = setTimeout(() => {
      setAnimationState('animating');
    }, 500);

    // End burst effect after 2s but animation continues
    burstTimeoutRef.current = setTimeout(() => {
      setIsBurstActive(false);
    }, 2000);

    // End full animation after 4-5 seconds
    const duration = category === 'sad' || category === 'thinking' || category === 'nature' || category === 'animals'
      ? 4500
      : 4000;

    animationTimeoutRef.current = setTimeout(() => {
      setAnimationState('idle');
      setEmojiPosition(null);
    }, duration + 500); // Add 500ms for the click effect
  }, [shouldAnimate, isBurstActive, category, updateEmojiPosition]);

  // Intersection Observer for viewport visibility
  useEffect(() => {
    if (!shouldAnimate) return;

    const container = containerRef.current;
    if (!container) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const [entry] = entries;

        if (entry.isIntersecting) {
          // Entered viewport
          if (animationState === 'paused') {
            // Resume animation
            setAnimationState('animating');
          } else if (!hasAutoPlayed && isNewest) {
            // Auto-play for newest message
            // Check if this is truly the newest (global check)
            if (currentNewestMessageId === null || messageId >= currentNewestMessageId) {
              currentNewestMessageId = messageId;
              setHasAutoPlayed(true);
              startAnimation();
            }
          }
        } else {
          // Left viewport
          if (animationState === 'animating') {
            setAnimationState('paused');
          }
        }
      },
      {
        threshold: 0.5,
      }
    );

    observer.observe(container);

    return () => {
      observer.disconnect();
    };
  }, [shouldAnimate, animationState, hasAutoPlayed, isNewest, messageId, startAnimation]);

  // Window focus/blur handling
  useEffect(() => {
    if (!shouldAnimate) return;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        // Window lost focus - pause
        if (animationState === 'animating') {
          setAnimationState('paused');
        }
      } else {
        // Window regained focus - resume if was paused
        if (animationState === 'paused') {
          setAnimationState('animating');
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [shouldAnimate, animationState]);

  // Cleanup timeouts on unmount
  useEffect(() => {
    return () => {
      if (animationTimeoutRef.current) {
        clearTimeout(animationTimeoutRef.current);
      }
      if (clickEffectTimeoutRef.current) {
        clearTimeout(clickEffectTimeoutRef.current);
      }
      if (burstTimeoutRef.current) {
        clearTimeout(burstTimeoutRef.current);
      }
    };
  }, []);

  // Update newest message ID when isNewest changes
  useEffect(() => {
    if (isNewest && messageId > (currentNewestMessageId || 0)) {
      currentNewestMessageId = messageId;
    }
  }, [isNewest, messageId]);

  // Build animation classes
  const emojiClasses = useMemo(() => {
    const classes = ['select-none', 'cursor-pointer', 'transition-transform', 'duration-150'];

    if (!shouldAnimate) {
      return classes.join(' ');
    }

    if (animationState === 'click-effect') {
      classes.push('emoji-pop');
    } else if (animationState === 'animating') {
      classes.push(getAnimationClass(category));
    } else if (animationState === 'paused') {
      classes.push(getAnimationClass(category), 'emoji-paused');
    }

    return classes.join(' ');
  }, [shouldAnimate, animationState, category, getAnimationClass]);

  const isClickEffect = animationState === 'click-effect';
  const isAnimating = animationState === 'animating';
  const isAnimatingOrClick = isAnimating || isClickEffect;

  // Check if we should show particles (any animation state and have position)
  const showParticles = shouldAnimate && isAnimatingOrClick && emojiPosition;

  // Render particle canvas through portal to escape overflow:hidden containers
  // Uses full viewport for maximum particle spread
  const particlePortal = showParticles && createPortal(
    <div
      style={{
        position: 'fixed',
        left: 0,
        top: 0,
        width: '100vw',
        height: '100vh',
        zIndex: 99999,
        pointerEvents: 'none',
        overflow: 'visible',
      }}
    >
      <ParticleCanvas
        category={category}
        isAnimating={isAnimating}
        isClickEffect={isBurstActive}
        width={window.innerWidth}
        height={window.innerHeight}
        centerX={emojiPosition.x}
        centerY={emojiPosition.y}
      />
    </div>,
    document.body
  );

  return (
    <>
      {/* Particle canvas rendered via portal to escape parent overflow */}
      {particlePortal}

      <div
        ref={containerRef}
        className="relative inline-flex items-center justify-center"
        style={{
          width: CONTAINER_SIZE,
          height: CONTAINER_SIZE,
          minWidth: CONTAINER_SIZE,
          minHeight: CONTAINER_SIZE,
        }}
        onClick={handleClick}
      >
        {/* The emoji itself */}
        <span
          ref={emojiRef}
          className={emojiClasses}
          style={{
            fontSize: EMOJI_SIZE,
            lineHeight: 1,
            display: 'inline-block',
          }}
          role="img"
          aria-label="animated emoji"
        >
          {extractedEmoji || emoji}
        </span>
      </div>
    </>
  );
}
