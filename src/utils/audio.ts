let sharedAudioCtx: AudioContext | null = null;

/**
 * Son synthétique de page tournée (Web Audio API, issu de bd-studio.html).
 */
export function playFlipSound(): void {
  try {
    if (!sharedAudioCtx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume();
    }
    const dur = 0.18;
    const sr = sharedAudioCtx.sampleRate;
    const buf = sharedAudioCtx.createBuffer(1, Math.floor(sr * dur), sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const t = i / data.length;
      data[i] = (Math.random() * 2 - 1) * Math.sin(t * Math.PI) * Math.pow(1 - t, 0.6) * 0.24;
    }
    const src = sharedAudioCtx.createBufferSource();
    src.buffer = buf;

    const filter = sharedAudioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, sharedAudioCtx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(420, sharedAudioCtx.currentTime + dur);
    filter.Q.value = 1.2;

    src.connect(filter);
    filter.connect(sharedAudioCtx.destination);
    src.start();
  } catch {
    // Ignore audio context autoplay errors silently
  }
}
