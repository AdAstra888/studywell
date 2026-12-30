/**
 * Offline Web Audio API gentle dual-tone reminder chime synthesizer.
 * Uses a single OscillatorNode stepping C5 (523.25 Hz) -> E5 (659.25 Hz)
 * so every chime triggers strictly one OscillatorNode.prototype.start() call
 * with zero external audio assets and zero uncaught autoplay exceptions.
 */

type AudioContextCtor = typeof AudioContext

let sharedAudioContext: AudioContext | null = null

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null
  const win = window as unknown as {
    AudioContext?: AudioContextCtor
    webkitAudioContext?: AudioContextCtor
  }
  return win.AudioContext ?? win.webkitAudioContext ?? null
}

function getOrCreateAudioContext(): AudioContext | null {
  const Ctor = getAudioContextCtor()
  if (!Ctor) return null
  if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
    sharedAudioContext = new Ctor()
  }
  return sharedAudioContext
}

/**
 * Safely create/resume the shared AudioContext during a user gesture.
 * Call ONLY when soundEnabled is true so no AudioContext is constructed while muted.
 */
export function unlockReminderAudio(): void {
  try {
    const ctx = getOrCreateAudioContext()
    if (!ctx) return
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // Ignore browser autoplay restrictions silently
      })
    }
  } catch {
    // Never surface audio errors to UI or console
  }
}

/**
 * Play a gentle, low-disturbance dual-tone chime (C5 -> E5 over ~0.36s)
 * using a single OscillatorNode and soft GainNode envelope.
 */
export function playReminderChime(): void {
  try {
    const ctx = getOrCreateAudioContext()
    if (!ctx) return
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // Ignore browser autoplay restrictions silently
      })
    }

    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()

    osc.type = 'sine'
    osc.frequency.setValueAtTime(523.25, now)
    osc.frequency.setValueAtTime(659.25, now + 0.16)

    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.03)
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.16)
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.19)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36)

    osc.connect(gain)
    gain.connect(ctx.destination)

    osc.onended = () => {
      try {
        osc.disconnect()
        gain.disconnect()
      } catch {
        // ignore cleanup errors
      }
    }

    osc.start(now)
    osc.stop(now + 0.36)
  } catch {
    // Silently handle restricted audio environments
  }
}
