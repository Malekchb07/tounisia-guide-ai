import { createFileRoute, Link } from "@tanstack/react-router";
import { useI18n, LANGUAGES, type Lang } from "@/lib/i18n";
import { Mic, Volume2, Play, Square, CheckCircle, XCircle, ArrowLeft, Activity } from "lucide-react";
import { useEffect, useRef, useState, useCallback } from "react";

type PermissionState = "unknown" | "granted" | "denied" | "prompt";

export const Route = createFileRoute("/voice-test")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "Voice Test — TourGuide AI" },
      { name: "description", content: "Test your microphone and speaker before chatting with the multilingual AI tourist guide for Djerba and Medenine." },
      { property: "og:title", content: "Voice Test — TourGuide AI" },
      { property: "og:description", content: "Check that your microphone and speaker work before using the AI guide." },
    ],
    links: [
      { rel: "canonical", href: "https://tounisia-guide-ai.lovable.app/voice-test" },
    ],
  }),
  component: VoiceTestPage,
});

function VoiceTestPage() {
  const { t, lang } = useI18n();
  const [micPermission, setMicPermission] = useState<PermissionState>("unknown");
  const [speakerReady, setSpeakerReady] = useState<boolean | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [hasRecorded, setHasRecorded] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number>(0);
  const chunksRef = useRef<Blob[]>([]);

  // Check speaker support on mount — assume available unless we prove otherwise
  useEffect(() => {
    if (typeof window === "undefined") return;
    const hasTTS = "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance !== "undefined";
    const hasAudio = typeof window.Audio !== "undefined" || typeof window.AudioContext !== "undefined";
    setSpeakerReady(hasTTS || hasAudio);
  }, []);

  // Check microphone permission status
  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.permissions) return;
    navigator.permissions
      .query({ name: "microphone" as PermissionName })
      .then((status) => {
        setMicPermission(status.state as PermissionState);
        const onChange = () => setMicPermission(status.state as PermissionState);
        status.addEventListener("change", onChange);
        return () => status.removeEventListener("change", onChange);
      })
      .catch(() => setMicPermission("prompt"));
  }, []);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }
    setIsRecording(false);
    setAudioLevel(0);
  }, []);

  const startRecording = async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices) {
      setMicPermission("denied");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setMicPermission("granted");

      const audioContext = new AudioContext();
      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      audioContextRef.current = audioContext;
      analyserRef.current = analyser;

      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const url = URL.createObjectURL(blob);
        setRecordedUrl(url);
        setHasRecorded(true);
        stream.getTracks().forEach((t) => t.stop());
      };

      mediaRecorder.start(100);
      setIsRecording(true);

      // Visualize audio levels
      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(dataArray);
        const average = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
        setAudioLevel(average / 255);
        animationFrameRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      setMicPermission("denied");
    }
  };

  const playBeep = () => {
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) { setSpeakerReady(false); return; }
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = 660;
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.25, ctx.currentTime + 0.05);
      gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.2);
      osc.connect(gain).connect(ctx.destination);
      setIsPlaying(true);
      osc.start();
      osc.stop(ctx.currentTime + 1.25);
      osc.onended = () => { setIsPlaying(false); ctx.close(); };
    } catch {
      setSpeakerReady(false);
      setIsPlaying(false);
    }
  };

  const playSample = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      playBeep();
      return;
    }
    const synth = window.speechSynthesis;

    // Create utterance synchronously inside the user gesture
    const utterance = new SpeechSynthesisUtterance(t("sampleText"));
    const bcp = LANGUAGES.find((l) => l.code === lang)?.bcp47 ?? "en-US";
    utterance.lang = bcp;
    utterance.rate = 0.95;
    utterance.pitch = 1.05;
    utterance.volume = 1;
    let started = false;
    utterance.onstart = () => { started = true; setIsPlaying(true); };
    utterance.onend = () => setIsPlaying(false);
    utterance.onerror = () => { setIsPlaying(false); if (!started) playBeep(); };
    // If TTS never starts within 1.5s, fall back to beep
    setTimeout(() => { if (!started) playBeep(); }, 1500);

    const assignVoiceAndSpeak = () => {
      const voices = synth.getVoices();
      const voice =
        voices.find((v) => v.lang === bcp) ||
        voices.find((v) => v.lang.startsWith(bcp.slice(0, 2)));
      if (voice) utterance.voice = voice;
      try { synth.cancel(); } catch {}
      try { synth.resume(); } catch {}
      // Small delay works around Chrome cancel+speak race
      setTimeout(() => synth.speak(utterance), 60);
    };

    if (synth.getVoices().length === 0) {
      const handler = () => {
        synth.removeEventListener("voiceschanged", handler);
        assignVoiceAndSpeak();
      };
      synth.addEventListener("voiceschanged", handler);
      // Fallback if voiceschanged never fires
      setTimeout(assignVoiceAndSpeak, 500);
    } else {
      assignVoiceAndSpeak();
    }
  };

  const stopSample = () => {
    if (typeof window !== "undefined") {
      try { window.speechSynthesis?.cancel(); } catch {}
    }
    setIsPlaying(false);
  };

  useEffect(() => {
    return () => {
      stopRecording();
      stopSample();
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl, stopRecording]);

  const micStatusColor =
    micPermission === "granted"
      ? "text-green-600 bg-green-50 border-green-200"
      : micPermission === "denied"
      ? "text-red-600 bg-red-50 border-red-200"
      : "text-amber-600 bg-amber-50 border-amber-200";

  const speakerStatusColor =
    speakerReady === true
      ? "text-green-600 bg-green-50 border-green-200"
      : speakerReady === false
      ? "text-red-600 bg-red-50 border-red-200"
      : "text-muted-foreground bg-muted border-border";

  return (
    <div className="mx-auto max-w-md px-5 py-6">
      <header className="mb-6 flex items-center gap-3">
        <Link
          to="/"
          aria-label="Back to home"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-card shadow-soft transition hover:bg-secondary"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h1 className="font-display text-2xl font-bold">{t("voiceTest")}</h1>
      </header>

      {/* Permission Status Cards */}
      <div className="mb-5 space-y-3">
        <div className={`flex items-center gap-3 rounded-2xl border p-4 ${micStatusColor}`}>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/80">
            <Mic className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <p className="text-sm font-semibold">{t("microphoneStatus")}</p>
            <p className="text-xs opacity-90">
              {micPermission === "granted"
                ? t("micWorking")
                : micPermission === "denied"
                ? t("micBlocked")
                : "Pending check"}
            </p>
          </div>
          {micPermission === "granted" ? (
            <CheckCircle className="h-5 w-5 shrink-0" />
          ) : micPermission === "denied" ? (
            <XCircle className="h-5 w-5 shrink-0" />
          ) : null}
        </div>

        <div className={`flex items-center gap-3 rounded-2xl border p-4 ${speakerStatusColor}`}>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/80">
            <Volume2 className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <p className="text-sm font-semibold">{t("speakerStatus")}</p>
            <p className="text-xs opacity-90">
              {speakerReady === true
                ? t("speakerWorking")
                : speakerReady === false
                ? t("speakerBlocked")
                : "Checking…"}
            </p>
          </div>
          {speakerReady === true ? (
            <CheckCircle className="h-5 w-5 shrink-0" />
          ) : speakerReady === false ? (
            <XCircle className="h-5 w-5 shrink-0" />
          ) : null}
        </div>
      </div>

      {/* Microphone Test */}
      <section className="mb-5 rounded-3xl border border-border bg-card p-5 shadow-soft">
        <h2 className="mb-3 font-display text-lg font-semibold">{t("testMicrophone")}</h2>
        {micPermission !== "granted" && (
          <button
            type="button"
            onClick={startRecording}
            className="mb-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-medium text-primary-foreground shadow-warm transition hover:opacity-90 active:scale-[0.98]"
          >
            <Mic className="h-4 w-4" />
            {t("grantPermission")}
          </button>
        )}

        {micPermission === "granted" && (
          <div className="space-y-3">
            {!isRecording && !hasRecorded && (
              <button
                type="button"
                onClick={startRecording}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-medium text-primary-foreground shadow-warm transition hover:opacity-90 active:scale-[0.98]"
              >
                <Mic className="h-4 w-4" />
                {t("testMicrophone")}
              </button>
            )}

            {isRecording && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-medium text-red-600">
                  <Activity className="h-4 w-4 animate-pulse" />
                  {t("recording")}
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-75"
                    style={{ width: `${audioLevel * 100}%` }}
                  />
                </div>
                <button
                  type="button"
                  onClick={stopRecording}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-red-500 px-4 py-3 text-sm font-medium text-white shadow-warm transition hover:bg-red-600 active:scale-[0.98]"
                >
                  <Square className="h-4 w-4" />
                  Stop
                </button>
              </div>
            )}

            {hasRecorded && recordedUrl && (
              <div className="space-y-3">
                <audio controls src={recordedUrl} className="w-full" />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setHasRecorded(false);
                      setRecordedUrl(null);
                    }}
                    className="flex-1 rounded-xl bg-muted px-4 py-2 text-sm font-medium transition hover:bg-secondary"
                  >
                    Retry
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Speaker Test */}
      <section className="rounded-3xl border border-border bg-card p-5 shadow-soft">
        <h2 className="mb-3 font-display text-lg font-semibold">{t("testSpeaker")}</h2>
        <button
          type="button"
          onClick={isPlaying ? stopSample : playSample}
          disabled={speakerReady === false}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sunset px-4 py-3 text-sm font-medium text-primary-foreground shadow-warm transition hover:opacity-90 disabled:opacity-50 active:scale-[0.98]"
        >
          {isPlaying ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          {isPlaying ? t("stop") : t("speakSample")}
        </button>
        <p className="mt-2 text-xs text-muted-foreground">{t("sampleText")}</p>
      </section>
    </div>
  );
}
