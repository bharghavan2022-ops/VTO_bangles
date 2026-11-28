"""Health and an explicit capability/honesty matrix the UI displays verbatim."""
from __future__ import annotations

from fastapi import APIRouter

from ..schemas import Capability

router = APIRouter(prefix="/api", tags=["meta"])

CAPABILITIES: list[Capability] = [
    Capability(feature="Live camera try-on", status="functional",
               detail="getUserMedia, with front/rear switching and permission handling. Frames are processed on-device."),
    Capability(feature="Landmark detection", status="functional",
               detail="MediaPipe Hand (21 pts), Face (478 pts + head pose) and Pose (33 pts) landmarkers run in-browser "
                      "via WebAssembly/WebGL."),
    Capability(feature="3D jewellery rendering", status="functional",
               detail="Procedural millimetre-accurate geometry with PBR metals and refractive faceted gems (Three.js)."),
    Capability(feature="Occlusion", status="simulated",
               detail="Depth-only proxy cylinders hide the back of bangles and rings. Earrings hide when the head "
                      "turns. Hair and hand-over-ear occlusion aren't modelled."),
    Capability(feature="Physical size / fit", status="simulated",
               detail="Scale is inferred from average adult proportions (hand breadth, face width, shoulder span). "
                      "This is NOT a fit measurement."),
    Capability(feature="Earlobe position", status="simulated",
               detail="The face model has no ear landmarks, so lobes are estimated from the jaw contour. "
                      "Fine-tune with the position controls."),
    Capability(feature="Lighting match", status="simulated",
               detail="Global brightness and colour temperature are sampled from the camera and applied to the "
                      "environment lighting. There's no per-pixel relighting or cast shadows on skin."),
    Capability(feature="Product photography & CAD models", status="awaiting-assets",
               detail="Products are demo content rendered from specs. GLB models can be supplied per product."),
    Capability(feature="Neck segmentation & hair occlusion", status="needs-research",
               detail="Needs a segmentation model (e.g. MediaPipe Image Segmenter) composited as an occluder."),
]


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/capabilities", response_model=list[Capability])
def capabilities() -> list[Capability]:
    return CAPABILITIES
