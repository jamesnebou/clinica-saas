"use client";

import { useRef, useState } from "react";
import { Play } from "lucide-react";
import { trackMarketingEvent } from "@/components/marketing/conversion-tracker";

const LOCATION = { location: "teste_gratis" };

// O arquivo só é baixado depois do toque, para não pesar a página de quem vem do anúncio.
export function SalesVideo({ src, poster, duration }) {
  const video = useRef(null);
  const sent = useRef(new Set());
  const [started, setStarted] = useState(false);

  function once(eventName) {
    if (sent.current.has(eventName)) return;
    sent.current.add(eventName);
    trackMarketingEvent(eventName, LOCATION);
  }

  function play() {
    setStarted(true);
    video.current?.focus();
    video.current?.play().catch(() => null);
  }

  return (
    <div className="relative mx-auto aspect-[9/16] w-full max-w-[300px] overflow-hidden rounded-2xl bg-black shadow-[0_24px_50px_rgb(0_0_0/45%)]">
      <video
        ref={video} src={src} poster={poster} preload="none" playsInline controls={started} aria-label="Vídeo: como a NexaWi Clínicas funciona" className="h-full w-full object-cover"
        onPlay={() => once("video_play")}
        onTimeUpdate={({ currentTarget: { currentTime, duration: total } }) => { if (total && currentTime / total >= 0.5) once("video_half"); }}
        onEnded={() => once("video_complete")}
      />
      {started ? null : (
        <button type="button" onClick={play} className="absolute inset-0 flex flex-col items-center justify-end bg-gradient-to-t from-black/80 via-black/10 to-transparent p-5 text-white">
          <span className="absolute left-1/2 top-1/2 grid h-20 w-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#c4570a] shadow-[0_10px_30px_rgb(0_0_0/50%)]"><Play size={34} fill="currentColor" className="ml-1" aria-hidden="true" /></span>
          <span className="text-lg font-black">Assistir ao vídeo</span>
          <span className="text-sm text-white/85">{duration}, com som</span>
        </button>
      )}
    </div>
  );
}
