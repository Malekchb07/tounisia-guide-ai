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
      const timeout = window.setTimeout(() => {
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

// Browsers don't expose a voice's gender, so match common voice names.
const FEMALE_HINTS =
  /female|woman|zira|hazel|susan|samantha|victoria|karen|moira|tessa|fiona|serena|amelie|audrey|julie|hortense|denise|elsa|alice|federica|paulina|helena|laura|monica|lucia|elvira|hoda|salma|zariyah|laila|katja|hedda|marlene|vicki|anna|aria|jenny|sonia/i;
const MALE_HINTS =
  /\bmale\b|\bman\b|david|george|mark|daniel|alex|fred|thomas|paul|claude|henri|jorge|pablo|diego|alvaro|luca|cosimo|stefan|conrad|naayf|hamed|maged|tarik|shakir|guy|ryan|christopher|eric|rafael/i;

export function pickSpeechVoice(
  targetBcp: string,
  gender?: "female" | "male",
): SpeechSynthesisVoice | undefined {
  const target = targetBcp.toLowerCase();
  const short = target.slice(0, 2);
  const voices = getSpeechVoices();
  const sameLang = voices.filter((v) => v.lang.toLowerCase().startsWith(short));
  if (gender && sameLang.length > 0) {
    const wanted = gender === "female" ? FEMALE_HINTS : MALE_HINTS;
    const other = gender === "female" ? MALE_HINTS : FEMALE_HINTS;
    const matches = sameLang.filter((v) => wanted.test(v.name) && !other.test(v.name));
    const exact = matches.find((v) => v.lang.toLowerCase() === target);
    if (exact || matches[0]) return exact ?? matches[0];
  }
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
    synth.resume();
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
