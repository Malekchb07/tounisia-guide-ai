let voiceLoadPromise: Promise<SpeechSynthesisVoice[]> | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];

function getSynth(): SpeechSynthesis | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  return window.speechSynthesis;
}

export function getSpeechVoices(): SpeechSynthesisVoice[] {
  const synth = getSynth();
  if (!synth) return cachedVoices;
  const voices = synth.getVoices?.() ?? [];
  if (voices.length > 0) cachedVoices = voices;
  return cachedVoices;
}

export function preloadSpeechVoices(timeoutMs = 2500): Promise<SpeechSynthesisVoice[]> {
  const synth = getSynth();
  if (!synth) return Promise.resolve([]);

  const ready = getSpeechVoices();
  if (ready.length > 0) return Promise.resolve(ready);
  if (voiceLoadPromise) return voiceLoadPromise;

  const promise: Promise<SpeechSynthesisVoice[]> = new Promise<SpeechSynthesisVoice[]>(
    (resolve) => {
      let done = false;
      let timeout: number;
      function finishAndClear() {
        finish();
        if (done) window.clearTimeout(timeout);
      }
      const finish = () => {
        if (done) return;
        const voices = getSpeechVoices();
        if (voices.length === 0) return;
        done = true;
        synth.removeEventListener?.("voiceschanged", finishAndClear);
        resolve(voices);
      };
      timeout = window.setTimeout(() => {
        done = true;
        synth.removeEventListener?.("voiceschanged", finishAndClear);
        resolve(getSpeechVoices());
      }, timeoutMs);

      synth.addEventListener?.("voiceschanged", finishAndClear);
      window.setTimeout(finishAndClear, 0);
    },
  ).finally(() => {
    voiceLoadPromise = null;
  });

  voiceLoadPromise = promise;
  return promise;
}

export function pickSpeechVoice(targetBcp: string): SpeechSynthesisVoice | undefined {
  const target = targetBcp.toLowerCase();
  const short = target.slice(0, 2);
  const voices = getSpeechVoices();
  return (
    voices.find((v) => v.lang.toLowerCase() === target) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(short)) ||
    voices.find((v) => v.lang.toLowerCase().includes(short))
  );
}

export function warmUpSpeechSynthesis(): void {
  const synth = getSynth();
  if (!synth || typeof SpeechSynthesisUtterance === "undefined") return;
  void preloadSpeechVoices();
  try {
    const warmup = new SpeechSynthesisUtterance(" ");
    warmup.volume = 0;
    warmup.rate = 1;
    synth.resume();
    synth.speak(warmup);
    window.setTimeout(() => {
      if (!synth.speaking) return;
      synth.cancel();
    }, 120);
  } catch {
    /* Ignore browsers that reject gesture warmup. */
  }
}

export function installSpeechWarmupListeners(): () => void {
  if (typeof window === "undefined") return () => {};
  const warmup = () => {
    warmUpSpeechSynthesis();
    cleanup();
  };
  const cleanup = () => {
    window.removeEventListener("pointerdown", warmup);
    window.removeEventListener("touchstart", warmup);
    window.removeEventListener("keydown", warmup);
  };
  window.addEventListener("pointerdown", warmup, { passive: true });
  window.addEventListener("touchstart", warmup, { passive: true });
  window.addEventListener("keydown", warmup);
  return cleanup;
}
