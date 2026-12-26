"use client";

import { useEffect, useRef } from "react";

const INTRO_PATH = "/nexus-intro.mp4?v=3";
const OPENING_ROUTES = new Set(["/", "/welcome", "/login", "/workspace"]);
const PWA_RESUME_DELAY_MS = 1000;
const FALLBACK_MS = 1450;
const PLAY_TIMEOUT_MS = 1800;
const MAX_INTRO_MS = 6500;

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
    const network=(navigator as Navigator & {connection?:{saveData?:boolean;effectiveType?:string}}).connection;
    if(network?.saveData||["slow-2g","2g"].includes(network?.effectiveType??""))return;
    // Keep standalone resume behavior, but avoid blocking every browser navigation.
    const seenKey="nexus:intro:"+INTRO_PATH;
    try{if(!standalone&&sessionStorage.getItem(seenKey))return;}catch{/* optional storage */}
    const eligible = () => OPENING_ROUTES.has(window.location.pathname) && !document.querySelector('.nexus-app[data-motion="reduced"]');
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
      if (!dialog || !video || active || motion.matches || !eligible() ||
          document.visibilityState !== "visible" || typeof dialog.showModal !== "function") return;
      initialPending = false;
      hiddenAt = null;
      active = true;
      lastStart = performance.now();
      const thisAttempt = ++attempt;
      dialog.dataset.intro = "loading";
      try {
        dialog.showModal();
        try{if(!standalone)sessionStorage.setItem(seenKey,"1");}catch{/* optional storage */}
        video.defaultMuted = true;
        video.muted = true;
        video.playsInline = true;
        video.setAttribute("webkit-playsinline", "");
        video.src = INTRO_PATH;
        startupTimer = window.setTimeout(fallback, PLAY_TIMEOUT_MS);
        hardTimer = window.setTimeout(finish, MAX_INTRO_MS);
        video.play().catch(() => { if (attempt === thisAttempt) fallback(); });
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
    // Safari can emit both page and visibility events for a single return.
    // Consume the background timestamp once, even for a very short switch.
    const hide = () => {
      hiddenAt ??= performance.now();
      if (active) finish();
    };
    const resume = () => {
      if (document.visibilityState !== "visible") return;
      const shouldResume = standalone && hiddenAt !== null &&
        performance.now() - hiddenAt >= PWA_RESUME_DELAY_MS;
      hiddenAt = null;
      // Preserve focus and the soft keyboard when returning to an active editor.
      const editing = document.activeElement?.matches('textarea, input, [contenteditable="true"], [role="textbox"]');
      if (initialPending || (shouldResume && !editing && !document.querySelector("dialog[open]"))) start();
      initialPending = false;
    };
    const onVisibility = () => document.visibilityState === "visible" ? resume() : hide();
    const onPreference = () => { if (!eligible()) finish(); };
    window.addEventListener("nexus:motion", onPreference);
    motion.addEventListener("change", onMotion);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", resume);
    dialog.addEventListener("cancel", onCancel);
    video.addEventListener("playing", onPlaying);
    video.addEventListener("ended", onEnded);
    video.addEventListener("error", fallback);
    resume();
    return () => {
      finish();
      window.removeEventListener("nexus:motion", onPreference);
      motion.removeEventListener("change", onMotion);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", resume);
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
