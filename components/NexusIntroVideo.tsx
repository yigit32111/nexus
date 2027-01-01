"use client";

import { useEffect, useRef } from "react";

const INTRO_PATH = "/nexus-intro.mp4?v=3";
const OPENING_ROUTES = new Set(["/", "/welcome", "/login", "/workspace"]);
const SEEN_KEY = "nexus:intro:seen";
const FALLBACK_MS = 1450;
const PLAY_TIMEOUT_MS = 1800;
const MAX_INTRO_MS = 6500;

// The first document consumes the opportunity, even on a non-opening route.
// sessionStorage survives reloads and page changes in both browsers and PWAs.
function claimFirstEntry() {
  try {
    if (sessionStorage.getItem(SEEN_KEY)) return false;
    sessionStorage.setItem(SEEN_KEY, "1");
    // Respect a visit already recorded by the previous browser build.
    return !sessionStorage.getItem("nexus:intro:/nexus-intro.mp4?v=3");
  } catch {
    // Skip optional media if this session cannot remember a dismissal.
    return false;
  }
}

export function NexusIntroVideo() {
  const firstEntry = useRef<boolean | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const finishRef = useRef<() => void>(() => {});

  useEffect(() => {
    const dialog = dialogRef.current;
    const video = videoRef.current;
    if (!dialog || !video) return;
    firstEntry.current ??= claimFirstEntry();
    if (!firstEntry.current) return;
    const network = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (network?.saveData || ["slow-2g", "2g"].includes(network?.effectiveType ?? "")) return;
    const eligible = () => OPENING_ROUTES.has(window.location.pathname) && !document.querySelector('.nexus-app[data-motion="reduced"]');
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let active = false;
    let lastStart = 0;
    let startupTimer = 0;
    let hardTimer = 0;

    function finish() {
      active = false;
      window.cancelAnimationFrame(frame);
      window.clearTimeout(startupTimer);
      window.clearTimeout(hardTimer);
      if (video?.hasAttribute("src")) {
        video.pause();
        video.removeAttribute("src");
        video.load();
      }
      if (dialog?.open) dialog.close();
    }
    finishRef.current = finish;

    function fallback() {
      if (!active || !dialog || !video || dialog.dataset.intro === "fallback") return;
      dialog.dataset.intro = "fallback";
      window.clearTimeout(startupTimer);
      window.clearTimeout(hardTimer);
      video.pause();
      hardTimer = window.setTimeout(finish, Math.max(350, FALLBACK_MS - (performance.now() - lastStart)));
    }

    function start() {
      firstEntry.current = false;
      if (!dialog || !video || active || motion.matches || !eligible() ||
          document.visibilityState !== "visible" || typeof dialog.showModal !== "function") return;
      active = true;
      lastStart = performance.now();
      dialog.dataset.intro = "loading";
      try {
        dialog.showModal();
        video.defaultMuted = true;
        video.muted = true;
        video.playsInline = true;
        video.setAttribute("webkit-playsinline", "");
        video.src = INTRO_PATH;
        startupTimer = window.setTimeout(fallback, PLAY_TIMEOUT_MS);
        hardTimer = window.setTimeout(finish, MAX_INTRO_MS);
        video.play().catch(fallback);
      } catch {
        if (dialog.open) fallback();
        else finish();
      }
    }

    const onPlaying = () => {
      if (!active || dialog.dataset.intro === "fallback") { video.pause(); return; }
      if (dialog.dataset.intro === "playing") return;
      dialog.dataset.intro = "playing";
      window.clearTimeout(startupTimer);
    };
    const onEnded = () => { if (dialog.dataset.intro === "playing") finish(); };
    const onMotion = () => { if (motion.matches) finish(); };
    const onCancel = (event: Event) => { event.preventDefault(); finish(); };
    // Only the first frame can start playback. Hiding the page ends it for good.
    const frame = window.requestAnimationFrame(start);
    const onVisibility = () => { if (document.visibilityState !== "visible") finish(); };
    const onPreference = () => { if (!eligible()) finish(); };
    window.addEventListener("nexus:motion", onPreference);
    motion.addEventListener("change", onMotion);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", finish);
    dialog.addEventListener("cancel", onCancel);
    video.addEventListener("playing", onPlaying);
    video.addEventListener("ended", onEnded);
    video.addEventListener("error", fallback);
    return () => {
      finish();
      window.removeEventListener("nexus:motion", onPreference);
      motion.removeEventListener("change", onMotion);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", finish);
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
        <strong>NEXUS<span>.</span></strong>
      </div>
      <button type="button" className="nexus-startup-skip" onClick={() => finishRef.current()}>Atla</button>
    </dialog>
  );
}
