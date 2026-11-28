import type { FaceLandmarker, HandLandmarker, PoseLandmarker } from "@mediapipe/tasks-vision";
import type { TrackerKind } from "@/lib/types";

/**
 * Lazy MediaPipe loader. Only the landmarker for the active category is downloaded and run,
 * which keeps mobile frame rates usable. Inference runs entirely in the browser.
 */
const WASM_BASE = "/mediapipe/wasm";
const MODELS: Record<TrackerKind, string> = {
  hand: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task",
  face: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task",
  pose: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task",
};

export type Landmarker = HandLandmarker | FaceLandmarker | PoseLandmarker;
export type RunningMode = "VIDEO" | "IMAGE";

type Entry = { lm: Landmarker; mode: RunningMode; delegate: "GPU" | "CPU" };
const loaded = new Map<TrackerKind, Promise<Entry>>();

async function create(kind: TrackerKind, mode: RunningMode): Promise<Entry> {
  const vision = await import("@mediapipe/tasks-vision");
  const fileset = await vision.FilesetResolver.forVisionTasks(WASM_BASE);
  const make = async (delegate: "GPU" | "CPU"): Promise<Entry> => {
    const baseOptions = { modelAssetPath: MODELS[kind], delegate };
    let lm: Landmarker;
    if (kind === "hand") {
      lm = await vision.HandLandmarker.createFromOptions(fileset, {
        baseOptions, runningMode: mode, numHands: 1,
        minHandDetectionConfidence: 0.55, minHandPresenceConfidence: 0.55, minTrackingConfidence: 0.5,
      });
    } else if (kind === "face") {
      lm = await vision.FaceLandmarker.createFromOptions(fileset, {
        baseOptions, runningMode: mode, numFaces: 1, outputFacialTransformationMatrixes: true,
        minFaceDetectionConfidence: 0.5, minFacePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
      });
    } else {
      lm = await vision.PoseLandmarker.createFromOptions(fileset, {
        baseOptions, runningMode: mode, numPoses: 1,
        minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
      });
    }
    return { lm, mode, delegate };
  };
  try {
    return await make("GPU");
  } catch (e) {
    console.warn(`[tracking] GPU delegate failed for ${kind}, falling back to CPU`, e);
    return make("CPU");
  }
}

export async function getLandmarker(kind: TrackerKind, mode: RunningMode): Promise<Entry> {
  let p = loaded.get(kind);
  if (!p) {
    p = create(kind, mode);
    loaded.set(kind, p);
    p.catch(() => loaded.delete(kind));
  }
  const entry = await p;
  if (entry.mode !== mode) {
    await entry.lm.setOptions({ runningMode: mode });
    entry.mode = mode;
  }
  return entry;
}

export function closeAllLandmarkers() {
  loaded.forEach((p) => p.then((e) => e.lm.close()).catch(() => {}));
  loaded.clear();
}
