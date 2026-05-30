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

  const promise: Promise<SpeechSynthesisVoice[]> = new Promise<SpeechSynthesisVoice[]>((resolve) => {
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
  }).finally(() => {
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