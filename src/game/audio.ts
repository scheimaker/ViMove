import { Howl, Howler } from 'howler'

/**
 * Audio System - Howler.js Integration
 * 
 * Manages all game sound effects:
 * - slice: satisfying cut sound
 * - splat: juice impact
 * - miss: whoosh (swipe but no hit)
 * - combo: rising tone for combo chains
 * - gameover: game over jingle
 * 
 * iOS AudioContext unlock is handled automatically by Howler.js
 * on first user interaction.
 */

interface AudioSounds {
  slice: Howl
  splat: Howl
  miss: Howl
  combo: Howl
  gameover: Howl
}

let sounds: AudioSounds | null = null
let isMuted = false

/**
 * Initialize audio system with Howler.js
 * Call this during game initialization
 */
export function initAudio(): void {
  if (sounds) {
    console.warn('[Audio] Already initialized')
    return
  }

  sounds = {
    slice: new Howl({
      src: ['/sounds/slice.mp3'],
      volume: 0.5,
      preload: true,
    }),
    splat: new Howl({
      src: ['/sounds/splat.mp3'],
      volume: 0.5,
      preload: true,
    }),
    miss: new Howl({
      src: ['/sounds/miss.mp3'],
      volume: 0.3,
      preload: true,
    }),
    combo: new Howl({
      src: ['/sounds/combo.mp3'],
      volume: 0.6,
      preload: true,
    }),
    gameover: new Howl({
      src: ['/sounds/gameover.mp3'],
      volume: 0.7,
      preload: true,
    }),
  }

  console.log('[Audio] Initialized with Howler.js')
}

/**
 * Play slice sound (fruit cut)
 */
export function playSlice(): void {
  if (!sounds) {
    console.warn('[Audio] Not initialized')
    return
  }
  if (isMuted) return
  sounds.slice.play()
}

/**
 * Play splat sound (juice impact)
 */
export function playSplat(): void {
  if (!sounds) {
    console.warn('[Audio] Not initialized')
    return
  }
  if (isMuted) return
  sounds.splat.play()
}

/**
 * Play miss sound (whoosh - swipe but no hit)
 */
export function playMiss(): void {
  if (!sounds) {
    console.warn('[Audio] Not initialized')
    return
  }
  if (isMuted) return
  sounds.miss.play()
}

/**
 * Play combo sound (rising tone for combo chains)
 */
export function playCombo(): void {
  if (!sounds) {
    console.warn('[Audio] Not initialized')
    return
  }
  if (isMuted) return
  sounds.combo.play()
}

/**
 * Play game over jingle
 */
export function playGameOver(): void {
  if (!sounds) {
    console.warn('[Audio] Not initialized')
    return
  }
  if (isMuted) return
  sounds.gameover.play()
}

/**
 * Toggle mute state for all sounds
 */
export function toggleMute(): void {
  isMuted = !isMuted
  Howler.mute(isMuted)
  // Expose mute state globally for UI updates
  ;(window as any).__audioMuted = isMuted
  console.log(`[Audio] Mute: ${isMuted}`)
}

/**
 * Set master volume (0-1)
 */
export function setVolume(level: number): void {
  const clampedLevel = Math.max(0, Math.min(1, level))
  Howler.volume(clampedLevel)
  console.log(`[Audio] Volume: ${Math.round(clampedLevel * 100)}%`)
}

/**
 * Get current mute state
 */
export function isMutedState(): boolean {
  return isMuted
}

/**
 * Cleanup audio resources (optional, for memory management)
 */
export function cleanupAudio(): void {
  if (!sounds) return
  
  Object.values(sounds).forEach((sound) => {
    sound.unload()
  })
  sounds = null
  console.log('[Audio] Cleaned up')
}
