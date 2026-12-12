"use client";

import { useEffect, useRef } from "react";

const INTRO_PATH = "/nexus-intro.mp4?v=3";
const OPENING_ROUTES = new Set(["/", "/welcome", "/login", "/workspace"]);
const PWA_RESUME_DELAY_MS = 1000;

export function NexusIntroVideo() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const finishRef = useRef<() => void>(() => {});

  useEffect(() => {
    const dialog = dialogRef.current;
    const video = videoRef.current;
    if (!dialog || !video) return;
    const standalone = window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (!OPENING_ROUTES.has(window.location.pathname)) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let active = false;
    let initialPending = true;
    let hiddenAt: number | null = null;
    let lastStart = -Infinity;
    let attempt = 0;
    let startupTimer = 0;
    let hardTimer = 0;

    function finish() {
      active = false;
      attempt++;
      window.clearTimeout(startupTimer);
      window.clearTimeout(hardTimer);
      video?.pause();
      if (dialog?.open) dialog.close();
    }
    finishRef.current = finish;

    function fallback() {
      if (!active || !dialog || !video || dialog.dataset.intro === "fallback") return;
      dialog.dataset.intro = "fallback";
      window.clearTimeout(startupTimer);
      window.clearTimeout(hardTimer);
      video.pause();
      hardTimer = window.setTimeout(finish, Math.max(250, 4000 - (performance.now() - lastStart)));
    }

    function start() {
      if (!dialog || !video || active || motion.matches ||
          document.visibilityState !== "visible" || typeof dialog.showModal !== "function") return;
      initialPending = false;
      hiddenAt = null;
      active = true;
      lastStart = performance.now();
      const thisAttempt = ++attempt;
      dialog.dataset.intro = "loading";
      try {
        dialog.showModal();
        video.defaultMuted = true;
        video.muted = true;
        video.playsInline = true;
        video.setAttribute("webkit-playsinline", "");
        video.src = INTRO_PATH;
        startupTimer = window.setTimeout(fallback, 2500);
        hardTimer = window.setTimeout(finish, 6500);
        video.play().catch(() => { if (attempt === thisAttempt) fallback(); });
      } catch {
        if (dialog.open) fallback();
        else finish();
      }
    }

    const onPlaying = () => {
      if (!active || dialog.dataset.intro === "fallback") { video.pause(); return; }
      dialog.dataset.intro = "playing";
      window.clearTimeout(startupTimer);
    };
    const onEnded = () => { if (dialog.dataset.intro === "playing") finish(); };
    const onMotion = () => { if (motion.matches) finish(); };
    const onCancel = (event: Event) => { event.preventDefault(); finish(); };
    const onVisibility = () => {
      if (document.visibilityState !== "visible") {
        if (hiddenAt === null) hiddenAt = performance.now();
        if (active) finish();
      } else if (initialPending || (standalone && hiddenAt !== null && performance.now() - hiddenAt >= PWA_RESUME_DELAY_MS)) {
        start();
      }
    };
    const onPageHide = () => { hiddenAt = performance.now(); if (active) finish(); };
    const onPageShow = (event: PageTransitionEvent) => {
      if (initialPending || (standalone && event.persisted && performance.now() - lastStart >= PWA_RESUME_DELAY_MS)) start();
    };

    motion.addEventListener("change", onMotion);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    dialog.addEventListener("cancel", onCancel);
    video.addEventListener("playing", onPlaying);
    video.addEventListener("ended", onEnded);
    video.addEventListener("error", fallback);
    start();
    return () => {
      finish();
      motion.removeEventListener("change", onMotion);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
      dialog.removeEventListener("cancel", onCancel);
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("ended", onEnded);
      video.removeEventListener("error", fallback);
    };
  }, []);

  return (
    <dialog ref={dialogRef} className="nexus-startup-intro" aria-label="NEXUS açılış animasyonu">
      <video ref={videoRef} muted playsInline autoPlay preload="none" aria-hidden="true" className="nexus-startup-video" />
      <div className="nexus-startup-fallback" aria-hidden="true">
        <span className="nexus-startup-glow" />
        <strong>NEXUS <span>7.0</span></strong>
      </div>
      <button type="button" className="nexus-startup-skip" onClick={() => finishRef.current()}>Atla</button>
    </dialog>
  );
}
