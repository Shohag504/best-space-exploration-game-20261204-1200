// audio.js — the ship's sounds, synthesized with WebAudio: no audio files, no network.
// One job: bleeps, chimes and the thrust hum. Everything is guarded: silence is never an error.

/** Create the sound board. Call `unlock()` from a user gesture before playing. */
export function createAudio() {
  return { ctx: null, muted: false, hum: null, humGain: null };
}

/** Build the AudioContext on first user gesture (browsers block audio before one). */
export function unlockAudio(audio) {
  if (audio.ctx) {
    if (audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audio.ctx = new AC();
  } catch {
    audio.ctx = null;
  }
}

/** One short tone. `freq` in Hz, `dur` in seconds, `type` an oscillator type, `vol` 0..1. */
function tone(audio, freq, dur, type = 'sine', vol = 0.12, when = 0) {
  if (!audio.ctx || audio.muted) return;
  try {
    const t0 = audio.ctx.currentTime + when;
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(audio.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  } catch {
    // Sound is garnish; a failure must never break the game.
  }
}

/** A two-note blip when a scan starts. */
export function playScanStart(audio) {
  tone(audio, 660, 0.12, 'sine', 0.1);
  tone(audio, 880, 0.14, 'sine', 0.1, 0.09);
}

/** A rising chime when a site is surveyed. */
export function playDiscovery(audio) {
  tone(audio, 523, 0.16, 'sine', 0.12);
  tone(audio, 659, 0.16, 'sine', 0.12, 0.1);
  tone(audio, 784, 0.28, 'sine', 0.14, 0.2);
}

/** A dull thud when the ship hits a rock. */
export function playHit(audio) {
  tone(audio, 110, 0.2, 'triangle', 0.2);
  tone(audio, 70, 0.25, 'sine', 0.18, 0.02);
}

/** A soft click for UI actions. */
export function playClick(audio) {
  tone(audio, 440, 0.06, 'square', 0.05);
}

/** A low warning when fuel runs out. */
export function playFuelWarning(audio) {
  tone(audio, 220, 0.3, 'sawtooth', 0.08);
  tone(audio, 220, 0.3, 'sawtooth', 0.08, 0.35);
}

/** Start or stop the quiet thrust hum while the engine burns. */
export function setThrustHum(audio, on) {
  if (!audio.ctx || audio.muted) return;
  try {
    if (on && !audio.hum) {
      const osc = audio.ctx.createOscillator();
      const gain = audio.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(55, audio.ctx.currentTime);
      gain.gain.setValueAtTime(0, audio.ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.035, audio.ctx.currentTime + 0.1);
      osc.connect(gain).connect(audio.ctx.destination);
      osc.start();
      audio.hum = osc;
      audio.humGain = gain;
    } else if (!on && audio.hum) {
      const osc = audio.hum;
      const gain = audio.humGain;
      gain.gain.linearRampToValueAtTime(0, audio.ctx.currentTime + 0.08);
      osc.stop(audio.ctx.currentTime + 0.12);
      audio.hum = null;
      audio.humGain = null;
    }
  } catch {
    audio.hum = null;
    audio.humGain = null;
  }
}
