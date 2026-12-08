/**
 * RingtoneService - Manages ringtone audio playback for incoming calls
 * Supports looping playback until explicitly stopped
 *
 * Note: Browsers require user interaction before allowing audio playback.
 * Call `unlock()` on first user interaction to enable ringtone playback.
 */

import { soundUrl } from '../utils/soundUrl';

const RINGTONE_URL = soundUrl('ringtone.mp3');

class RingtoneService {
  private audio: HTMLAudioElement | null = null;
  private isPlaying: boolean = false;
  private isUnlocked: boolean = false;
  private unlockPromise: Promise<void> | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      this.audio = new Audio(RINGTONE_URL);
      this.audio.loop = true;
      this.audio.volume = 0.7;

      // Handle audio ending (shouldn't happen with loop, but just in case)
      this.audio.addEventListener('ended', () => {
        if (this.isPlaying && this.audio) {
          this.audio.currentTime = 0;
          this.audio.play().catch(() => {});
        }
      });

      // Handle errors
      this.audio.addEventListener('error', (e) => {
        console.error('[RingtoneService] Audio error:', e);
        this.isPlaying = false;
      });
    }
  }

  /**
   * Unlock audio playback - must be called from a user interaction event
   * This "warms up" the audio context so ringtone can play automatically later
   */
  async unlock(): Promise<void> {
    if (this.isUnlocked || !this.audio) return;

    // Prevent multiple unlock attempts
    if (this.unlockPromise) {
      return this.unlockPromise;
    }

    this.unlockPromise = (async () => {
      try {
        // Set volume to 0 temporarily
        const originalVolume = this.audio!.volume;
        this.audio!.volume = 0;

        // Play and immediately pause to unlock audio context
        await this.audio!.play();
        this.audio!.pause();
        this.audio!.currentTime = 0;

        // Restore volume
        this.audio!.volume = originalVolume;

        this.isUnlocked = true;
      } catch (error) {
        console.warn('[RingtoneService] Failed to unlock audio:', error);
      } finally {
        this.unlockPromise = null;
      }
    })();

    return this.unlockPromise;
  }

  /**
   * Check if audio is unlocked for playback
   */
  isAudioUnlocked(): boolean {
    return this.isUnlocked;
  }

  /**
   * Start playing the ringtone (loops until stopped)
   */
  play(): void {
    if (!this.audio || this.isPlaying) return;

    this.audio.currentTime = 0;
    this.audio.play()
      .then(() => {
        this.isPlaying = true;
      })
      .catch((error) => {
        console.error('[RingtoneService] Failed to play ringtone:', error);
        this.isPlaying = false;
      });
  }

  /**
   * Stop the ringtone
   */
  stop(): void {
    if (!this.audio) return;

    this.audio.pause();
    this.audio.currentTime = 0;
    this.isPlaying = false;
  }

  /**
   * Check if ringtone is currently playing
   */
  isRinging(): boolean {
    return this.isPlaying;
  }

  /**
   * Set the ringtone volume
   * @param volume - Volume level (0-100)
   */
  setVolume(volume: number): void {
    if (this.audio) {
      this.audio.volume = Math.max(0, Math.min(100, volume)) / 100;
    }
  }

  /**
   * Get the current volume (0-100)
   */
  getVolume(): number {
    return this.audio ? Math.round(this.audio.volume * 100) : 70;
  }
}

// Export singleton instance
export const ringtoneService = new RingtoneService();
