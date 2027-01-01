"use client";

/* eslint-disable @next/next/no-img-element -- animation frames must not go through the image optimizer */
import { useEffect, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

const FRAME_MS = 130;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function useReducedMotion() {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(REDUCED_MOTION);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
}

/** A seated agent. While `typing`, it plays the frames from the office file. */
export function OfficeCharacter({ frames, typing, className }: { frames: string[]; typing: boolean; className?: string }) {
  const animate = !useReducedMotion() && typing;
  const [loaded, setLoaded] = useState(false);
  const [tick, setTick] = useState(0);

  // Wait for every frame, so the first loop doesn't flicker.
  useEffect(() => {
    if (!animate || loaded) return;
    let cancelled = false;
    Promise.all(
      frames.map((src) => {
        const image = new Image();
        image.src = src;
        return image.decode();
      }),
    ).then(
      () => !cancelled && setLoaded(true),
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [animate, loaded, frames]);

  useEffect(() => {
    if (!animate || !loaded) return;
    const timer = setInterval(() => setTick((value) => value + 1), FRAME_MS);
    return () => clearInterval(timer);
  }, [animate, loaded]);

  const playing = animate && loaded;
  const current = playing ? tick % frames.length : 0;

  // Frames stay stacked and only their opacity changes.
  return (playing ? frames : frames.slice(0, 1)).map((src, index) => (
    <img
      key={src}
      src={src}
      alt=""
      draggable={false}
      className={cn("absolute inset-0 size-full select-none", index !== current && "opacity-0", className)}
    />
  ));
}
