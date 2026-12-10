import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronLeft, ChevronRight, Footprints, Hand, RotateCcw, Square, X } from "lucide-react";
import { getLocationBySlug } from "@/lib/locations.functions";
import { useI18n } from "@/lib/i18n";
import { useGuide } from "@/lib/guides";
import { useGuideSpeech } from "@/hooks/use-guide-speech";
import { GuideStage } from "@/components/tour/GuideStage";
import type { TourMode } from "@/lib/tour/director";
import { requestMotionPermission, startMotionSensing, type Orientation } from "@/lib/tour/motion";
import { warmUpSpeechSynthesis } from "@/lib/speech";

type TourSearch = { place?: string; point?: number };

export const Route = createFileRoute("/tour")({
  validateSearch: (s: Record<string, unknown>): TourSearch => {
    const point = Number(s.point);
    return {
      place: typeof s.place === "string" && s.place ? s.place.slice(0, 120) : undefined,
      point: Number.isInteger(point) && point > 0 ? point : undefined,
    };
  },
  head: () => ({
    meta: [
      { title: "AR tour — TourGuide AI" },
      {
        name: "description",
        content:
          "Augmented-reality tour of Djerba and Medenine: a 3D guide walks with you through the monument and tells the story of each spot.",
      },
    ],
  }),
  component: TourPage,
});

/** Split a text into narration chunks short enough for every speech engine. */
function chunk(text: string | null | undefined, max = 230): string[] {
  if (!text) return [];
  const sentences = text
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?؟])\s+/);
  const out: string[] = [];
  let cur = "";
  for (const s of sentences) {
    if (cur && (cur + " " + s).length > max) {
      out.push(cur);
      cur = s;
    } else {
      cur = cur ? `${cur} ${s}` : s;
    }
  }
  if (cur) out.push(cur);
  return out;
}

function TourPage() {
  const { place, point } = Route.useSearch();
  const navigate = useNavigate();
  const { t } = useI18n();
  const { guide } = useGuide();
  const getLocation = useServerFn(getLocationBySlug);

  const { data: loc } = useQuery({
    queryKey: ["location", place],
    queryFn: () => getLocation({ data: { slug: place! } }),
    enabled: !!place,
  });

  const stations = useMemo(() => {
    if (loc) {
      const parts = [...chunk(loc.description), ...chunk(loc.historical_info)];
      const welcome = t("tourWelcome").replace("{place}", loc.title);
      return parts.length ? [`${welcome} ${parts[0]}`, ...parts.slice(1)] : [welcome];
    }
    return [t("tourDemo1"), t("tourDemo2"), t("tourDemo3")];
  }, [loc, t]);

  const [started, setStarted] = useState(false);
  const [cameraOk, setCameraOk] = useState<boolean | null>(null);
  const [sensorsOk, setSensorsOk] = useState<boolean | null>(null);
  const [index, setIndex] = useState(Math.max(0, (point ?? 1) - 1));
  const [mode, setMode] = useState<TourMode>("wait");
  const [walking, setWalking] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const orientationRef = useRef<Orientation | null>(null);
  const mouthRef = useRef(0);
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const current = stations[Math.min(index, stations.length - 1)];
  const narration = started && mode === "talk" ? current : undefined;
  const { speaking, blocked, mouth, speak, stop, retrySpeak } = useGuideSpeech({
    text: narration,
    autoSpeak: true,
  });
  mouthRef.current = speaking ? mouth.y : 0;

  // Story finished → the guide waits, facing the visitor.
  const spokeRef = useRef(false);
  useEffect(() => {
    if (speaking) spokeRef.current = true;
    else if (spokeRef.current && modeRef.current === "talk") {
      spokeRef.current = false;
      setMode("wait");
    }
  }, [speaking]);
  useEffect(() => {
    spokeRef.current = false;
  }, [index]);

  // Visitor walks → the guide turns its back and walks ahead.
  // Visitor stops → the guide comes back and tells the next spot's story.
  const wasWalking = useRef(false);
  useEffect(() => {
    if (!started) return;
    if (walking) {
      setMode("walkAhead");
    } else if (wasWalking.current) {
      setIndex((i) => Math.min(i + 1, stations.length - 1));
      setMode("approach");
    }
    wasWalking.current = walking;
  }, [walking, started, stations.length]);

  const onSettledChange = (settled: boolean) => {
    if (settled && modeRef.current === "approach") setMode("talk");
  };

  const goTo = (i: number) => {
    const next = Math.max(0, Math.min(stations.length - 1, i));
    stop();
    setIndex(next);
    setWalking(false);
    wasWalking.current = false;
    // Already standing in front of the visitor: talk right away.
    setMode(
      modeRef.current === "walkAhead" || modeRef.current === "approach" ? "approach" : "talk",
    );
  };

  const start = async () => {
    warmUpSpeechSynthesis();
    // Ask for everything inside the same tap (required on iOS).
    const motionP = requestMotionPermission();
    const cameraP = navigator.mediaDevices?.getUserMedia
      ? navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        })
      : Promise.reject(new Error("no camera API"));

    setStarted(true);
    setMode("talk");

    try {
      const stream = await cameraP;
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraOk(true);
    } catch (err) {
      console.warn("[Tour] camera unavailable", err);
      setCameraOk(false);
    }
    setSensorsOk(await motionP);
  };

  // Motion sensing once the tour has started.
  useEffect(() => {
    if (!started || sensorsOk === false) return;
    let gotOrientation = false;
    const stopSensing = startMotionSensing({
      onWalkingChange: setWalking,
      onOrientation: (o) => {
        gotOrientation = true;
        orientationRef.current = o;
      },
    });
    const check = window.setTimeout(() => {
      if (!gotOrientation) setSensorsOk(false);
    }, 3000);
    return () => {
      window.clearTimeout(check);
      stopSensing();
    };
  }, [started, sensorsOk]);

  // Release the camera when leaving.
  useEffect(
    () => () => {
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
    },
    [],
  );

  const close = () => {
    stop();
    if (place) navigate({ to: "/location/$slug", params: { slug: place } });
    else navigate({ to: "/" });
  };

  const counter = t("pointOf")
    .replace("{n}", String(Math.min(index, stations.length - 1) + 1))
    .replace("{total}", String(stations.length));

  return (
    <div className="fixed inset-0 z-[60] overflow-hidden bg-black text-white">
      <video
        ref={videoRef}
        className="absolute inset-0 h-full w-full object-cover"
        playsInline
        muted
        autoPlay
      />
      {cameraOk !== true && <div className="absolute inset-0 bg-sunset opacity-90" />}

      {started && (
        <GuideStage
          guide={guide}
          mode={mode}
          speaking={speaking}
          mouthRef={mouthRef}
          orientationRef={orientationRef}
          onSettledChange={onSettledChange}
          className="absolute inset-0"
        />
      )}

      {/* Top bar */}
      <div className="absolute inset-x-0 top-0 flex items-center gap-3 bg-gradient-to-b from-black/60 to-transparent px-4 pb-6 pt-[max(1rem,env(safe-area-inset-top))]">
        <button
          type="button"
          onClick={close}
          aria-label={t("closeTour")}
          className="rounded-full bg-black/40 p-2 backdrop-blur"
        >
          <X className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-lg font-semibold">{loc?.title ?? t("arTour")}</p>
          {started && (
            <p className="text-xs opacity-80">
              {counter} · {guide.name}
            </p>
          )}
        </div>
      </div>

      {!started ? (
        <div className="absolute inset-0 flex items-center justify-center p-6">
          <div className="max-w-sm rounded-3xl bg-black/55 p-6 text-center backdrop-blur">
            <Hand className="mx-auto h-10 w-10" />
            <h1 className="mt-3 font-display text-2xl font-bold">{t("arTour")}</h1>
            <p className="mt-2 text-sm opacity-90">{t("tourIntro")}</p>
            <button
              type="button"
              onClick={() => void start()}
              className="mt-5 w-full rounded-full bg-primary px-5 py-3 font-semibold text-primary-foreground shadow-warm"
            >
              {t("startTour")}
            </button>
          </div>
        </div>
      ) : (
        <div className="absolute inset-x-0 bottom-0 space-y-2 bg-gradient-to-t from-black/70 to-transparent px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-10">
          {cameraOk === false && (
            <p className="rounded-xl bg-black/50 px-3 py-1.5 text-xs">{t("cameraUnavailable")}</p>
          )}
          {sensorsOk === false && (
            <p className="rounded-xl bg-black/50 px-3 py-1.5 text-xs">{t("motionUnavailable")}</p>
          )}
          <p
            className="max-h-24 overflow-y-auto rounded-2xl bg-black/45 px-4 py-3 text-sm leading-relaxed backdrop-blur"
            aria-live="polite"
          >
            {mode === "walkAhead" ? t("walkingNow") : current}
          </p>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => goTo(index - 1)}
              disabled={index === 0}
              aria-label={t("prevPoint")}
              className="rounded-full bg-black/45 p-3 backdrop-blur disabled:opacity-40"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              data-avatar-speech-control="true"
              onClick={() => {
                if (speaking) return stop();
                if (blocked) return retrySpeak();
                if (mode === "talk") speak();
                else goTo(index);
              }}
              className="flex items-center gap-2 rounded-full bg-black/45 px-4 py-3 text-sm backdrop-blur"
            >
              {speaking ? <Square className="h-4 w-4" /> : <RotateCcw className="h-4 w-4" />}
              {speaking ? t("stop") : t("replay")}
            </button>
            <button
              type="button"
              onClick={() => setWalking((w) => !w)}
              aria-pressed={walking}
              className={`flex items-center gap-2 rounded-full px-4 py-3 text-sm backdrop-blur ${
                walking ? "bg-primary text-primary-foreground" : "bg-black/45"
              }`}
            >
              <Footprints className="h-4 w-4" />
              {walking ? t("iStopped") : t("iAmWalking")}
            </button>
            <button
              type="button"
              onClick={() => goTo(index + 1)}
              disabled={index >= stations.length - 1}
              aria-label={t("nextPoint")}
              className="rounded-full bg-black/45 p-3 backdrop-blur disabled:opacity-40"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
