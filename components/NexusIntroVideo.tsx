"use client";

import { useEffect, useRef } from "react";

const INTRO_PATH = "/nexus-intro.mp4";
const OPENING_ROUTES = new Set(["/", "/welcome", "/login"]);

export function NexusIntroVideo() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const skipRef = useRef<HTMLButtonElement>(null);
  const finishRef = useRef<() => void>(() => {});

  useEffect(() => {
    const dialog = dialogRef.current;
    const video = videoRef.current;
    if (!dialog || !video || !OPENING_ROUTES.has(window.location.pathname)) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches || document.visibilityState !== "visible" || typeof dialog.showModal !== "function") return;
    let closed = false;
    let startupTimer = 0;
    let hardTimer = 0;
    const finish = () => {
      if (closed) return;
      closed = true;
      window.clearTimeout(startupTimer);
      window.clearTimeout(hardTimer);
      video.pause();
      if (dialog.open) dialog.close();
    };
    finishRef.current = finish;
    const onMotion = () => { if (motion.matches) finish(); };
    const onHidden = () => { if (document.visibilityState !== "visible") finish(); };
    const onPlaying = () => window.clearTimeout(startupTimer);
    const onCancel = (event: Event) => { event.preventDefault(); finish(); };
    motion.addEventListener("change", onMotion);
    document.addEventListener("visibilitychange", onHidden);
    dialog.addEventListener("cancel", onCancel);
    video.addEventListener("playing", onPlaying);
    video.addEventListener("ended", finish);
    video.addEventListener("error", finish);
    try {
      dialog.showModal();
      skipRef.current?.focus({ preventScroll: true });
      video.defaultMuted = true;
      video.muted = true;
      video.playsInline = true;
      startupTimer = window.setTimeout(finish, 2500);
      hardTimer = window.setTimeout(finish, 6500);
      video.src = INTRO_PATH;
      video.play().catch(finish);
    } catch {
      finish();
    }
    return () => {
      finish();
      motion.removeEventListener("change", onMotion);
      document.removeEventListener("visibilitychange", onHidden);
      dialog.removeEventListener("cancel", onCancel);
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("ended", finish);
      video.removeEventListener("error", finish);
    };
  }, []);

  return (
    <dialog ref={dialogRef} className="nexus-startup-intro" aria-label="NEXUS açılış animasyonu">
      <video ref={videoRef} muted playsInline autoPlay preload="none" aria-hidden="true" className="nexus-startup-video" />
      <button ref={skipRef} type="button" className="nexus-startup-skip" onClick={() => finishRef.current()}>Atla</button>
    </dialog>
  );
}
