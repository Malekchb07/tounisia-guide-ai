import { useEffect, useRef, useState } from "react";
import { useI18n, LANGUAGES } from "@/lib/i18n";
import {
  getSpeechVoices,
  pickSpeechVoice,
  preloadSpeechVoices,
  warmUpSpeechSynthesis,
} from "@/lib/speech";
import { Volume2, Square, RotateCcw } from "lucide-react";

type Props = {
  text?: string;
  autoSpeak?: boolean;
  size?: "sm" | "md" | "lg";
  showControls?: boolean;
};

// Rough TTS duration estimate (ms) based on chars + rate.
// ~14 chars/second at rate 1.0 is a decent average across languages.
function estimateTtsDuration(text: string, rate = 1): number {
  const chars = Math.max(1, text.trim().length);
  const base = (chars / 14) * 1000;
  return Math.max(800, base / Math.max(0.5, rate));
}

// Viseme-ish mouth shape from a character. Returns { openY, openX } in 0..1.
function visemeFor(ch: string): { y: number; x: number } {
  const c = ch.toLowerCase();
  if ("aàâä".includes(c)) return { y: 1.0, x: 0.9 };
  if ("oôöuùûü".includes(c)) return { y: 0.85, x: 0.55 };
  if ("eéèêëiïî".includes(c)) return { y: 0.45, x: 1.0 };
  if ("mbp".includes(c)) return { y: 0.05, x: 0.75 };
  if ("fv".includes(c)) return { y: 0.2, x: 0.8 };
  if ("lnrtdszc".includes(c)) return { y: 0.5, x: 0.85 };
  if (c === " " || c === "," || c === "." || c === ";" || c === "!" || c === "?")
    return { y: 0.08, x: 0.7 };
  return { y: 0.55, x: 0.85 };
}

export function Avatar({ text, autoSpeak = false, size = "md", showControls = true }: Props) {
  const { lang, t } = useI18n();
  const [speaking, setSpeaking] = useState(false);
  const [blocked, setBlocked] = useState(false);
  // Mouth opening: y = vertical aperture 0..1, x = horizontal stretch 0..1
  const [mouth, setMouth] = useState<{ y: number; x: number }>({ y: 0.1, x: 0.7 });
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const primedUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const speakingRef = useRef(false);
  const ttsStartedRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const lipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    speakingRef.current = speaking;
  }, [speaking]);

  const dim = size === "lg" ? "h-44 w-44" : size === "sm" ? "h-20 w-20" : "h-32 w-32";

  const stopLipsync = () => {
    if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (lipTimerRef.current) clearTimeout(lipTimerRef.current);
    lipTimerRef.current = null;
    setMouth({ y: 0.05, x: 0.7 });
  };

  // Drive mouth shape over an estimated duration by stepping through `text`
  // at a per-char tempo, with a subtle rAF jitter for organic motion.
  const startLipsync = (sourceText: string, durationMs: number) => {
    stopLipsync();
    const chars = sourceText.replace(/\s+/g, " ").split("");
    if (chars.length === 0) return;
    const perChar = Math.max(35, durationMs / chars.length);
    let i = 0;
    let current = visemeFor(chars[0]);
    let target = current;
    const start = performance.now();
    let lastStep = start;

    const step = (now: number) => {
      const elapsed = now - start;
      if (elapsed >= durationMs || !speakingRef.current) {
        stopLipsync();
        return;
      }
      if (now - lastStep >= perChar) {
        i = Math.min(chars.length - 1, i + 1);
        target = visemeFor(chars[i]);
        lastStep = now;
      }
      // Smooth lerp toward target + small jitter
      const lerp = 0.35;
      const jitter = (Math.random() - 0.5) * 0.08;
      current = {
        y: Math.max(0, Math.min(1, current.y + (target.y - current.y) * lerp + jitter)),
        x: Math.max(0.4, Math.min(1, current.x + (target.x - current.x) * lerp)),
      };
      setMouth(current);
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);

    // Safety stop
    lipTimerRef.current = setTimeout(stopLipsync, durationMs + 400);
  };

  const createPrimedUtterance = (source = "gesture") => {
    if (typeof window === "undefined" || typeof SpeechSynthesisUtterance === "undefined")
      return null;
    const u = new SpeechSynthesisUtterance("");
    primedUtteranceRef.current = u;
    console.info("[Avatar] primed empty utterance created", { source });
    return u;
  };

  const speakWithRemoteTts = async (speakText: string, targetLang: string) => {
    const bcp = LANGUAGES.find((l) => l.code === targetLang)?.bcp47 ?? "en-US";
    console.info("[Avatar] remote TTS fallback requested", {
      text: speakText.slice(0, 60),
      lang: bcp,
    });
    try {
      audioRef.current?.pause();
      audioRef.current = null;
      const params = new URLSearchParams({ text: speakText.slice(0, 240), lang: bcp.slice(0, 2) });
      // Fetch as blob with credentials so preview-auth cookies are sent and
      // a 302→HTML redirect surfaces as a real error instead of an
      // "unsupported source" failure in <audio>.
      const response = await fetch(`/api/public/tts?${params.toString()}`, {
        credentials: "include",
        redirect: "follow",
      });
      const ct = response.headers.get("content-type") ?? "";
      if (!response.ok || !ct.startsWith("audio/")) {
        console.warn("[Avatar] remote TTS endpoint did not return audio", {
          status: response.status,
          contentType: ct,
        });
        doSpeak(speakText, targetLang, null, false);
        return;
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onplay = () => {
        ttsStartedRef.current = true;
        setBlocked(false);
        setSpeaking(true);
        speakingRef.current = true;
        startLipsync(speakText, estimateTtsDuration(speakText));
        console.info("[Avatar] remote TTS onplay", { text: speakText.slice(0, 60), lang: bcp });
      };
      audio.onended = () => {
        setSpeaking(false);
        speakingRef.current = false;
        stopLipsync();
        URL.revokeObjectURL(url);
        console.info("[Avatar] remote TTS onended", { text: speakText.slice(0, 60), lang: bcp });
      };
      audio.onerror = () => {
        setSpeaking(false);
        speakingRef.current = false;
        stopLipsync();
        setBlocked(true);
        URL.revokeObjectURL(url);
        console.warn("[Avatar] remote TTS failed", { text: speakText.slice(0, 60), lang: bcp });
      };
      await audio.play();
    } catch (err) {
      console.warn("[Avatar] remote TTS play blocked or failed", err);
      setBlocked(true);
    }
  };

  const doSpeak = (
    overrideText?: string,
    overrideLang?: string,
    primedUtterance?: SpeechSynthesisUtterance | null,
    preferRemote = false,
  ) => {
    const speakText = (overrideText ?? text ?? "").trim();
    const targetLang = overrideLang ?? lang;
    console.info("[Avatar] doSpeak called", { text: speakText.slice(0, 60), lang: targetLang });
    if (typeof window === "undefined" || !speakText) {
      console.warn("[Avatar] doSpeak skipped — no window or empty text");
      return;
    }
    ttsStartedRef.current = false;
    if (!("speechSynthesis" in window)) {
      console.warn("[Avatar] doSpeak skipped — speechSynthesis unavailable");
      setBlocked(true);
      return;
    }
    if (preferRemote) {
      console.info("[Avatar] using remote TTS immediately from user gesture", {
        text: speakText.slice(0, 60),
        lang: targetLang,
      });
      void speakWithRemoteTts(speakText, targetLang);
      return;
    }
    const synth = window.speechSynthesis;
    // Hard reset: cancel any queued/in-flight utterance before creating a new one.
    try {
      synth.cancel();
      console.info("[Avatar] synth.cancel() executed");
    } catch {
      /* Speech synthesis may be unavailable on some browsers. */
    }
    // Detach handlers from the previous utterance so late callbacks don't leak.
    if (utteranceRef.current) {
      const prev = utteranceRef.current;
      prev.onstart = null;
      prev.onend = null;
      prev.onerror = null;
      prev.onboundary = null;
      utteranceRef.current = null;
    }
    stopLipsync();
    setSpeaking(false);
    speakingRef.current = false;
    try {
      synth.resume();
    } catch {
      /* Speech synthesis may be unavailable on some browsers. */
    }
    if (getSpeechVoices().length === 0) {
      console.warn("[Avatar] no local speech voices available — using remote TTS fallback", {
        text: speakText.slice(0, 60),
        lang: targetLang,
      });
      void speakWithRemoteTts(speakText, targetLang);
      return;
    }
    const u = primedUtterance ?? primedUtteranceRef.current ?? new SpeechSynthesisUtterance("");
    primedUtteranceRef.current = null;
    u.text = speakText;
    const bcp = LANGUAGES.find((l) => l.code === targetLang)?.bcp47 ?? "en-US";
    const v = pickSpeechVoice(bcp);
    if (v) {
      u.voice = v;
      console.info("[Avatar] picked voice", v.name, "for", bcp);
    } else {
      console.warn("[Avatar] no voice found for", bcp);
    }
    u.lang = bcp;
    u.rate = 0.98;
    u.pitch = 1.05;
    const estimated = estimateTtsDuration(speakText, u.rate);
    let started = false;
    let actualStart = 0;
    u.onstart = () => {
      if (utteranceRef.current !== u) return;
      started = true;
      ttsStartedRef.current = true;
      actualStart = performance.now();
      setBlocked(false);
      setSpeaking(true);
      speakingRef.current = true;
      console.info("[Avatar] TTS onstart", { text: speakText.slice(0, 60), lang: bcp });
      startLipsync(speakText, estimated);
    };
    u.onboundary = (ev: SpeechSynthesisEvent) => {
      if (utteranceRef.current !== u) return;
      if (ev.name && ev.name !== "word") return;
      const remainingText = speakText.slice(ev.charIndex || 0);
      if (!remainingText) return;
      const elapsed = performance.now() - actualStart;
      const remaining = Math.max(300, estimated - elapsed);
      startLipsync(remainingText, remaining);
    };
    u.onend = () => {
      if (utteranceRef.current !== u) return;
      console.info("[Avatar] TTS onend", { text: speakText.slice(0, 60) });
      setSpeaking(false);
      speakingRef.current = false;
      stopLipsync();
    };
    u.onerror = (ev: SpeechSynthesisErrorEvent) => {
      if (utteranceRef.current !== u) return;
      console.warn("[Avatar] TTS onerror", ev.error, { text: speakText.slice(0, 60), lang: bcp });
      setSpeaking(false);
      speakingRef.current = false;
      stopLipsync();
      if (!started) setBlocked(true);
    };
    utteranceRef.current = u;
    try {
      synth.speak(u);
      console.info("[Avatar] synth.speak() queued", { text: speakText.slice(0, 60), lang: bcp });
    } catch (err) {
      console.warn("[Avatar] synth.speak() threw", err);
      setBlocked(true);
    }
    setTimeout(() => {
      if (utteranceRef.current !== u) return;
      if (!started) {
        console.warn("[Avatar] TTS never started within 1500ms — switching to remote TTS", {
          text: speakText.slice(0, 60),
          lang: bcp,
        });
        try {
          synth.cancel();
        } catch {
          /* Ignore unsupported cancellation. */
        }
        utteranceRef.current = null;
        void speakWithRemoteTts(speakText, targetLang);
      }
    }, 1500);
  };

  const speak = () => {
    setBlocked(false);
    if (typeof window === "undefined") return;
    // Speak immediately so manual clicks keep the browser's audio permission gesture.
    // If voices are still loading, the browser will use the best default for `u.lang`.
    warmUpSpeechSynthesis();
    doSpeak(undefined, undefined, createPrimedUtterance("manual-speak"), true);
  };

  const retrySpeak = () => {
    console.info("[Avatar] retrySpeak clicked");
    setBlocked(false);
    speak();
    setTimeout(() => {
      if (!ttsStartedRef.current) setBlocked(true);
    }, 1800);
  };

  const stop = () => {
    console.info("[Avatar] stop() called");
    if (typeof window !== "undefined") {
      try {
        window.speechSynthesis?.cancel();
      } catch {
        /* Ignore unsupported speech cancellation. */
      }
    }
    audioRef.current?.pause();
    audioRef.current = null;
    setSpeaking(false);
    speakingRef.current = false;
    stopLipsync();
  };

  useEffect(() => {
    if (!autoSpeak || !text) {
      console.info("[Avatar] autoSpeak effect skipped", { autoSpeak, hasText: !!text });
      return;
    }
    // Snapshot current text/lang so async callbacks always use the latest values
    // that triggered this effect (avoids stale closure on rapid route/lang changes).
    const currentText = text;
    const currentLang = lang;
    console.info("[Avatar] autoSpeak effect RUN", {
      text: currentText.slice(0, 60),
      lang: currentLang,
    });

    // Immediately cancel any in-flight speech from a previous route/lang.
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
        console.info("[Avatar] autoSpeak cancelled previous speech");
      } catch {
        /* ignore */
      }
    }
    stopLipsync();
    setSpeaking(false);
    speakingRef.current = false;
    setBlocked(false);

    let spoken = false;
    let cancelled = false;
    let checkId: ReturnType<typeof setTimeout> | undefined;
    let retryId: ReturnType<typeof setTimeout> | undefined;
    const cleanup = () => {
      window.removeEventListener("pointerdown", trigger);
      window.removeEventListener("keydown", trigger);
      window.removeEventListener("touchstart", trigger);
      window.removeEventListener("scroll", trigger);
    };

    const trigger = (event?: Event) => {
      const target = event?.target instanceof Element ? event.target : null;
      if (target?.closest('[data-avatar-speech-control="true"]')) return;
      if (spoken || cancelled) return;
      console.info("[Avatar] autoSpeak user-gesture trigger", {
        text: currentText.slice(0, 60),
        lang: currentLang,
      });
      setBlocked(false);
      const primed = createPrimedUtterance("autoSpeak-gesture");
      warmUpSpeechSynthesis();
      doSpeak(currentText, currentLang, primed, true);
      setTimeout(() => {
        if (cancelled) return;
        if (ttsStartedRef.current) {
          spoken = true;
          console.info("[Avatar] autoSpeak gesture-trigger succeeded");
        } else {
          setBlocked(true);
          console.warn("[Avatar] autoSpeak gesture-trigger failed — still blocked");
        }
      }, 700);
      cleanup();
    };

    console.info("[Avatar] autoSpeak attaching immediate gesture listeners");
    window.addEventListener("pointerdown", trigger);
    window.addEventListener("keydown", trigger);
    window.addEventListener("touchstart", trigger);
    window.addEventListener("scroll", trigger);

    const id = setTimeout(() => {
      void preloadSpeechVoices().then(() => {
        if (cancelled || spoken) return;
        console.info("[Avatar] autoSpeak voices preloaded — calling doSpeak", {
          text: currentText.slice(0, 60),
          lang: currentLang,
        });
        doSpeak(currentText, currentLang);
        checkId = setTimeout(() => {
          if (cancelled) return;
          if (!ttsStartedRef.current) {
            console.warn("[Avatar] autoSpeak first attempt failed, retrying doSpeak", {
              text: currentText.slice(0, 60),
              lang: currentLang,
            });
            doSpeak(currentText, currentLang);
            retryId = setTimeout(() => {
              if (cancelled) return;
              if (!ttsStartedRef.current) {
                console.warn("[Avatar] autoSpeak retry also failed — showing blocked", {
                  text: currentText.slice(0, 60),
                  lang: currentLang,
                });
                setBlocked(true);
              } else {
                spoken = true;
                console.info("[Avatar] autoSpeak retry succeeded");
              }
            }, 1200);
          } else {
            spoken = true;
            console.info("[Avatar] autoSpeak first attempt succeeded");
          }
        }, 2200);
      });
    }, 300);

    return () => {
      console.info("[Avatar] autoSpeak CLEANUP", {
        text: currentText.slice(0, 60),
        lang: currentLang,
      });
      cancelled = true;
      clearTimeout(id);
      if (checkId) clearTimeout(checkId);
      if (retryId) clearTimeout(retryId);
      cleanup();
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, lang, autoSpeak]);

  useEffect(() => () => stop(), []);

  const mouthRy = 1.5 + mouth.y * 7.5; // 1.5..9
  const mouthRx = 7 + mouth.x * 6; // 7..13

  return (
    <div className="flex flex-col items-center gap-3">
      <div className={`relative ${dim} avatar-bob`}>
        <div className="absolute inset-0 rounded-full bg-sunset opacity-30 blur-2xl" />
        <svg viewBox="0 0 200 200" className="relative h-full w-full drop-shadow-xl" aria-hidden>
          <defs>
            <linearGradient id="skin" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#f5d6b8" />
              <stop offset="1" stopColor="#e0b08a" />
            </linearGradient>
            <linearGradient id="scarf" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="oklch(0.585 0.155 38)" />
              <stop offset="1" stopColor="oklch(0.42 0.12 28)" />
            </linearGradient>
            <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="oklch(0.82 0.13 84)" />
              <stop offset="1" stopColor="oklch(0.974 0.014 80)" />
            </linearGradient>
          </defs>
          <circle cx="100" cy="100" r="96" fill="url(#bg)" />
          <path
            d="M40 110 C40 60, 160 60, 160 110 L160 150 C160 175, 130 190, 100 190 C70 190, 40 175, 40 150 Z"
            fill="url(#scarf)"
          />
          <ellipse cx="100" cy="115" rx="44" ry="50" fill="url(#skin)" />
          <path
            d="M60 90 Q100 75 140 90 L140 100 Q100 88 60 100 Z"
            fill="oklch(0.27 0.04 145)"
            opacity="0.6"
          />
          <g>
            <ellipse cx="84" cy="112" rx="4" ry={speaking ? 4 : 5} fill="#2b1d12" />
            <ellipse cx="116" cy="112" rx="4" ry={speaking ? 4 : 5} fill="#2b1d12" />
          </g>
          <circle cx="74" cy="132" r="6" fill="oklch(0.7 0.13 25)" opacity="0.35" />
          <circle cx="126" cy="132" r="6" fill="oklch(0.7 0.13 25)" opacity="0.35" />
          {/* Mouth — driven by lipsync state */}
          <g style={{ transformOrigin: "100px 148px", transition: "transform 60ms linear" }}>
            <ellipse
              cx="100"
              cy="148"
              rx={speaking ? mouthRx : 11}
              ry={speaking ? mouthRy : 2.5}
              fill="#7a2a1a"
              style={{ transition: "rx 70ms linear, ry 70ms linear" }}
            />
            {/* Inner mouth shadow for depth when wide open */}
            {speaking && mouth.y > 0.4 && (
              <ellipse
                cx="100"
                cy={148 + mouthRy * 0.2}
                rx={mouthRx * 0.6}
                ry={mouthRy * 0.55}
                fill="#3a0f08"
                opacity={0.6}
              />
            )}
          </g>
          <circle cx="56" cy="130" r="3" fill="oklch(0.82 0.13 84)" />
          <circle cx="144" cy="130" r="3" fill="oklch(0.82 0.13 84)" />
        </svg>
      </div>
      {showControls && text && (
        <button
          type="button"
          data-avatar-speech-control="true"
          onClick={speaking ? stop : speak}
          className="inline-flex items-center gap-2 rounded-full bg-card px-4 py-2 text-sm font-medium text-foreground shadow-soft transition hover:bg-secondary"
        >
          {speaking ? <Square className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          {speaking ? t("stop") : t("listen")}
        </button>
      )}
      {blocked && (
        <button
          type="button"
          data-avatar-speech-control="true"
          onClick={retrySpeak}
          className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-soft transition hover:bg-primary/90"
        >
          <RotateCcw className="h-4 w-4" />
          {t("trySpeaking")}
        </button>
      )}
    </div>
  );
}
