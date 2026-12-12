"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export function NexusIntroVideo({ children }: { children: ReactNode }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    function sync() {
      if (!video) return;
      if (motion.matches) {
        video.pause();
        video.removeAttribute("src");
        video.load();
      } else {
        video.src = "/nexus-intro.mp4";
        video.play().catch(() => setPlaying(false));
      }
    }
    sync();
    motion.addEventListener("change", sync);
    return () => {
      motion.removeEventListener("change", sync);
      video.pause();
    };
  }, []);
  return (
    <div className={`nexus-intro${playing ? " nexus-intro-playing" : ""}`}>
      <div className="nexus-intro-fallback">{children}</div>
      <video
        ref={videoRef}
        className="nexus-intro-video"
        muted
        playsInline
        autoPlay
        preload="none"
        aria-hidden="true"
        onPlaying={() => setPlaying(true)}
        onError={() => setPlaying(false)}
        onEmptied={() => setPlaying(false)}
      />
    </div>
  );
}
