// Procedural sound effects, synthesized with WebAudio: no audio files ship with the game.
// The context is created lazily on the first user gesture (browsers block audio before that),
// and every effect is a short oscillator or filtered-noise envelope. M toggles mute.
import { MUTE_KEY } from './config.js';

export function createAudio() {
  let context = null;
  let master = null;
  let noiseBuffer = null;
  let muted = false;
  try {
    muted = window.localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    muted = false;
  }

  function ensure() {
    if (context !== null) return true;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.32;
      master.connect(context.destination);
      noiseBuffer = context.createBuffer(1, context.sampleRate * 0.5, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    } catch {
      context = null;
      return false;
    }
    return true;
  }

  /** Call from a user gesture so the browser lets audio start. */
  function unlock() {
    if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
  }

  function tone({ type, from, to, duration, volume, delay = 0 }) {
    if (!ensure() || muted) return;
    const start = context.currentTime + delay;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(1, from), start);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + duration);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  function noise({ duration, volume, cutoff, delay = 0 }) {
    if (!ensure() || muted) return;
    const start = context.currentTime + delay;
    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, cutoff * 0.2), start + duration);
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(start);
    source.stop(start + duration + 0.02);
  }

  return {
    unlock,
    get isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      try {
        window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
      } catch {
        // Storage can be off: mute then lasts this visit only.
      }
      if (master !== null) master.gain.value = muted ? 0 : 0.32;
      return muted;
    },
    shoot() {
      tone({ type: 'square', from: 920, to: 240, duration: 0.08, volume: 0.16 });
    },
    explosion(big) {
      noise({ duration: big ? 0.5 : 0.28, volume: big ? 0.5 : 0.32, cutoff: big ? 900 : 1400 });
      tone({ type: 'sine', from: big ? 160 : 220, to: 40, duration: big ? 0.4 : 0.22, volume: 0.3 });
    },
    pickup(combo) {
      const step = Math.min(combo, 12);
      const base = 620 * 2 ** (step / 12);
      tone({ type: 'sine', from: base, to: base * 1.5, duration: 0.12, volume: 0.22 });
    },
    nearMiss() {
      tone({ type: 'triangle', from: 1400, to: 1800, duration: 0.06, volume: 0.12 });
    },
    hit() {
      noise({ duration: 0.35, volume: 0.45, cutoff: 1100 });
      tone({ type: 'sawtooth', from: 320, to: 60, duration: 0.35, volume: 0.3 });
    },
    waveHorn() {
      tone({ type: 'triangle', from: 392, to: 392, duration: 0.16, volume: 0.22 });
      tone({ type: 'triangle', from: 523, to: 523, duration: 0.22, volume: 0.22, delay: 0.14 });
    },
    waveClear() {
      tone({ type: 'triangle', from: 523, to: 523, duration: 0.12, volume: 0.2 });
      tone({ type: 'triangle', from: 659, to: 659, duration: 0.12, volume: 0.2, delay: 0.1 });
      tone({ type: 'triangle', from: 784, to: 784, duration: 0.2, volume: 0.22, delay: 0.2 });
    },
    gameOver() {
      tone({ type: 'triangle', from: 392, to: 370, duration: 0.3, volume: 0.24 });
      tone({ type: 'triangle', from: 311, to: 294, duration: 0.3, volume: 0.24, delay: 0.28 });
      tone({ type: 'triangle', from: 233, to: 220, duration: 0.55, volume: 0.24, delay: 0.56 });
    },
    uiClick() {
      tone({ type: 'sine', from: 700, to: 900, duration: 0.05, volume: 0.14 });
    },
  };
}
