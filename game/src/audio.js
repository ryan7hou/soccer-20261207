// Every sound is synthesised with WebAudio: no audio files, no network. A kick is a
// low thump, a whistle is two piercing tones, a goal is a rising crowd swell, and a
// save is a short glove smack. Nothing here is needed for the game to run.

export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  /** Unlock audio on the first user gesture; browsers block it before then. */
  function unlock() {
    const ctx = ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(freq, dur, type, gain, when) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    const start = ctx.currentTime + (when || 0);
    amp.gain.setValueAtTime(0, start);
    amp.gain.linearRampToValueAtTime(gain, start + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.001, start + dur);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  function noise(dur, gain, filterFreq, when) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const length = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const amp = ctx.createGain();
    amp.gain.value = gain;
    source.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    source.start(ctx.currentTime + (when || 0));
  }

  function kick() {
    tone(140, 0.12, 'sine', 0.5, 0);
    noise(0.08, 0.25, 900, 0);
  }

  function whistle(blasts) {
    for (let i = 0; i < blasts; i += 1) {
      tone(2350, 0.28, 'square', 0.12, i * 0.4);
      tone(2450, 0.28, 'square', 0.08, i * 0.4);
    }
  }

  function cheer() {
    noise(1.4, 0.5, 1200, 0);
    noise(1.1, 0.35, 2400, 0.15);
    tone(660, 0.5, 'triangle', 0.1, 0);
    tone(880, 0.5, 'triangle', 0.1, 0.1);
  }

  function save() {
    noise(0.12, 0.4, 500, 0);
    tone(220, 0.1, 'sine', 0.3, 0);
  }

  function toggleMute() {
    muted = !muted;
    return muted;
  }

  return { unlock, kick, whistle, cheer, save, toggleMute, isMuted: () => muted };
}
