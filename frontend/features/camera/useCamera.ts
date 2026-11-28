"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type CameraState = "idle" | "requesting" | "live" | "denied" | "unavailable" | "insecure" | "error";
export type Facing = "user" | "environment";

/**
 * Camera lifecycle: permission is requested only when start() is called (i.e. after the user
 * opts in), every track is stopped on stop()/unmount, and failures map to user-facing states.
 */
export function useCamera() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [state, setState] = useState<CameraState>("idle");
  const [facing, setFacing] = useState<Facing>("user");
  const [canSwitch, setCanSwitch] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setDims(null);
    setState("idle");
  }, []);

  const start = useCallback(async (want: Facing = "user") => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setState(window.isSecureContext ? "unavailable" : "insecure");
      return false;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    setState("requesting");
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: want }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
      });
      streamRef.current = stream;
      const v = videoRef.current;
      if (!v) throw new Error("Video element missing");
      v.srcObject = stream;
      v.muted = true;
      v.playsInline = true;
      await v.play();
      if (!v.videoWidth) await new Promise((r) => v.addEventListener("loadedmetadata", r, { once: true }));
      setDims({ w: v.videoWidth, h: v.videoHeight });
      const settings = stream.getVideoTracks()[0]?.getSettings();
      setFacing((settings?.facingMode as Facing) ?? want);
      const devices = await navigator.mediaDevices.enumerateDevices();
      setCanSwitch(devices.filter((d) => d.kind === "videoinput").length > 1);
      setState("live");
      return true;
    } catch (e) {
      const name = (e as DOMException)?.name;
      if (name === "NotAllowedError" || name === "SecurityError") setState("denied");
      else if (name === "NotFoundError" || name === "OverconstrainedError") setState("unavailable");
      else {
        setState("error");
        setError((e as Error)?.message ?? String(e));
      }
      return false;
    }
  }, []);

  const switchCamera = useCallback(() => start(facing === "user" ? "environment" : "user"), [facing, start]);

  useEffect(() => stop, [stop]);

  return { videoRef, state, facing, canSwitch, error, dims, start, stop, switchCamera };
}
