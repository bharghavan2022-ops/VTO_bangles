"""Demonstration catalogue for the fictional house "Maison Lumière".

Every product is DEMO CONTENT. Geometry is described in millimetres so the
client can render it at a physically plausible scale relative to the tracked
body part. When real CAD/GLB assets exist, swap `model.kind` to "gltf" and
point `model.url` at the asset; tracking code does not change.
"""
from __future__ import annotations

from .schemas import Product, TryOn, TryOnDefaults, TryOnModel, Variant

METALS: dict[str, dict[str, str]] = {
    "yellow-gold": {"label": "18k Yellow Gold", "colour": "Yellow"},
    "rose-gold": {"label": "18k Rose Gold", "colour": "Rose"},
    "white-gold": {"label": "18k White Gold", "colour": "White"},
    "platinum": {"label": "Platinum 950", "colour": "White"},
    "silver": {"label": "Sterling Silver 925", "colour": "Silver"},
}

# Relative price uplift per metal against the base (yellow gold) price.
METAL_FACTOR = {"yellow-gold": 1.0, "rose-gold": 1.0, "white-gold": 1.06, "platinum": 1.32, "silver": 0.28}


def _variants(pid: str, base: float, metals: list[str], sizes: list[str] | None = None) -> list[Variant]:
    out: list[Variant] = []
    for m in metals:
        for s in sizes or [None]:
            suffix = f"-{s}" if s else ""
            out.append(
                Variant(
                    id=f"{m}{suffix}",
                    label=METALS[m]["label"] + (f" · {s}" if s else ""),
                    metal=m,
                    colour=METALS[m]["colour"],
                    size=s,
                    price=round(base * METAL_FACTOR[m], -1),
                    sku=f"ML-{pid.upper()}-{m[:2].upper()}{suffix.upper()}",
                    in_stock=not (m == "platinum" and s == "2-8"),
                )
            )
    return out


def _tryon(anchor: str, tracker: str, spec: dict, layerable: bool = False, notes: str | None = None,
           defaults: TryOnDefaults | None = None) -> TryOn:
    return TryOn(
        anchor=anchor,  # type: ignore[arg-type]
        tracker=tracker,  # type: ignore[arg-type]
        fidelity="procedural-3d",
        model=TryOnModel(kind="procedural", spec=spec),
        defaults=defaults or TryOnDefaults(),
        layerable=layerable,
        notes=notes,
    )


BANGLE_SIZES = ["2-4", "2-6", "2-8"]  # inches, Indian bangle sizing → 57.2 / 60.3 / 63.5 mm inner Ø
RING_SIZES = ["US-5", "US-6", "US-7", "US-8"]

PRODUCTS: list[Product] = [
    # ── Bangles & bracelets ────────────────────────────────────────────────
    Product(
        id="bg-aurelia",
        name="Aurélia Polished Bangle",
        category="bangles",
        collection="Essentials",
        material="18k Gold",
        colour="Yellow",
        price=2480,
        description="A weighty, high-polish round-profile bangle. It's the quiet foundation of any stack.",
        details=["Round 5 mm profile", "Solid 18k gold, 21 g (size 2-6)", "Slip-on, no clasp", "Hallmarked"],
        tags=["stackable", "everyday", "polished"],
        featured=True,
        variants=_variants("bg-aurelia", 2480, ["yellow-gold", "rose-gold", "white-gold"], BANGLE_SIZES),
        try_on=_tryon("wrist", "hand", {"type": "bangle", "profile": "round", "innerDiameterMm": 60.3,
                                         "thicknessMm": 5.0, "widthMm": 5.0}, layerable=True),
    ),
    Product(
        id="bg-celeste",
        name="Céleste Diamond Line Bangle",
        category="bangles",
        collection="Constellation",
        material="18k Gold, Diamonds",
        colour="White",
        price=6950,
        description="Thirty-two brilliant-cut diamonds channel-set across the upper arc of a slim flat bangle.",
        details=["32 brilliant-cut diamonds, 1.60 ct total", "F–G colour, VS clarity", "Flat 4 mm band",
                 "Hinged safety clasp"],
        tags=["diamond", "evening", "stackable"],
        featured=True,
        variants=_variants("bg-celeste", 6950, ["white-gold", "yellow-gold", "platinum"], BANGLE_SIZES),
        try_on=_tryon("wrist", "hand", {"type": "bangle", "profile": "flat", "innerDiameterMm": 60.3,
                                         "thicknessMm": 2.6, "widthMm": 4.2,
                                         "stones": {"count": 32, "sizeMm": 2.6, "gem": "diamond",
                                                    "arcDeg": 150}}, layerable=True),
    ),
    Product(
        id="bg-torsade",
        name="Torsade Rope Cuff",
        category="bangles",
        collection="Heritage",
        material="18k Gold",
        colour="Rose",
        price=3890,
        description="Hand-twisted rope strands form an open cuff with emerald-set terminals.",
        details=["Open cuff, adjustable fit", "Twisted 6 mm rope", "Two 4 mm cabochon emeralds"],
        tags=["heritage", "statement", "coloured-stone"],
        variants=_variants("bg-torsade", 3890, ["rose-gold", "yellow-gold"], BANGLE_SIZES),
        try_on=_tryon("wrist", "hand", {"type": "bangle", "profile": "twisted", "innerDiameterMm": 61.0,
                                         "thicknessMm": 6.0, "widthMm": 6.0, "openingDeg": 36,
                                         "stones": {"count": 2, "sizeMm": 4.5, "gem": "emerald",
                                                    "placement": "terminals"}}, layerable=True),
    ),
    # ── Earrings ───────────────────────────────────────────────────────────
    Product(
        id="er-lumen",
        name="Lumen Solitaire Studs",
        category="earrings",
        collection="Essentials",
        material="18k Gold, Diamonds",
        colour="White",
        price=3200,
        description="Four-prong martini settings that hold a pair of bright brilliant-cut diamonds close to the lobe.",
        details=["2 × 0.50 ct brilliant diamonds", "Four-prong martini setting", "Screw-back posts"],
        tags=["diamond", "everyday", "classic"],
        featured=True,
        variants=_variants("er-lumen", 3200, ["white-gold", "yellow-gold", "platinum"]),
        try_on=_tryon("earlobe", "face", {"type": "earring", "style": "stud", "stoneMm": 5.2, "gem": "diamond"}),
    ),
    Product(
        id="er-orbite",
        name="Orbite Medium Hoops",
        category="earrings",
        collection="Constellation",
        material="18k Gold",
        colour="Yellow",
        price=1850,
        description="Hollow tubular hoops, light enough for all-day wear, with a mirror finish.",
        details=["28 mm diameter", "3 mm tube", "Hinged snap closure"],
        tags=["hoops", "everyday", "polished"],
        variants=_variants("er-orbite", 1850, ["yellow-gold", "rose-gold", "white-gold", "silver"]),
        try_on=_tryon("earlobe", "face", {"type": "earring", "style": "hoop", "diameterMm": 28, "tubeMm": 3.0}),
    ),
    Product(
        id="er-rosee",
        name="Rosée Sapphire Drops",
        category="earrings",
        collection="Heritage",
        material="18k Gold, Sapphire, Diamonds",
        colour="Rose",
        price=4600,
        description="Pear-cut blue sapphires swing beneath diamond-set bails. They catch the light as you move.",
        details=["2 × 1.1 ct pear sapphires", "Pavé diamond bail", "34 mm drop"],
        tags=["coloured-stone", "evening", "statement"],
        variants=_variants("er-rosee", 4600, ["rose-gold", "white-gold"]),
        try_on=_tryon("earlobe", "face", {"type": "earring", "style": "drop", "dropMm": 34, "stoneMm": 8.0,
                                           "gem": "sapphire", "accentGem": "diamond"},
                      notes="Drop swings with simulated pendulum physics."),
    ),
    # ── Necklaces ──────────────────────────────────────────────────────────
    Product(
        id="nk-etoile",
        name="Étoile Solitaire Pendant",
        category="necklaces",
        collection="Essentials",
        material="18k Gold, Diamond",
        colour="Yellow",
        price=2750,
        description="A single brilliant diamond suspended on a fine cable chain at princess length.",
        details=["0.70 ct brilliant diamond", "Cable chain, 1.2 mm", "45 cm (princess) with 40 cm ring"],
        tags=["diamond", "everyday", "classic"],
        featured=True,
        variants=_variants("nk-etoile", 2750, ["yellow-gold", "rose-gold", "white-gold"]),
        try_on=_tryon("neck", "pose", {"type": "necklace", "length": "princess", "chain": "cable",
                                        "chainMm": 1.2, "pendant": {"style": "solitaire", "gem": "diamond",
                                                                     "stoneMm": 5.8}}),
    ),
    Product(
        id="nk-riviere",
        name="Rivière Tennis Necklace",
        category="necklaces",
        collection="Constellation",
        material="Platinum, Diamonds",
        colour="White",
        price=18900,
        description="An unbroken river of graduated diamonds that sits close at collarbone length.",
        details=["96 brilliant diamonds, 9.8 ct total", "Graduated 2.4–3.6 mm", "Box clasp with double safety",
                 "40 cm"],
        tags=["diamond", "evening", "statement"],
        variants=_variants("nk-riviere", 18900, ["platinum", "white-gold", "yellow-gold"]),
        try_on=_tryon("neck", "pose", {"type": "necklace", "length": "choker", "chain": "tennis",
                                        "stoneMm": 3.2, "gem": "diamond", "pendant": None}),
    ),
    Product(
        id="nk-jardin",
        name="Jardin Emerald Drop Necklace",
        category="necklaces",
        collection="Heritage",
        material="18k Gold, Emerald",
        colour="Yellow",
        price=7400,
        description="An emerald-cut emerald hangs from a rope chain at matinee length, framed in a fine halo.",
        details=["3.2 ct emerald-cut emerald", "Rope chain, 1.8 mm", "55 cm (matinee)"],
        tags=["coloured-stone", "heritage", "statement"],
        variants=_variants("nk-jardin", 7400, ["yellow-gold", "rose-gold"]),
        try_on=_tryon("neck", "pose", {"type": "necklace", "length": "matinee", "chain": "rope",
                                        "chainMm": 1.8, "pendant": {"style": "drop", "gem": "emerald",
                                                                     "stoneMm": 10.0}}),
    ),
    # ── Rings ──────────────────────────────────────────────────────────────
    Product(
        id="rg-promesse",
        name="Promesse Solitaire Ring",
        category="rings",
        collection="Essentials",
        material="Platinum, Diamond",
        colour="White",
        price=5400,
        description="A one-carat brilliant raised in six slender claws above a knife-edge band.",
        details=["1.00 ct brilliant diamond", "Six-claw cathedral setting", "2 mm knife-edge band"],
        tags=["diamond", "engagement", "classic"],
        featured=True,
        variants=_variants("rg-promesse", 5400, ["platinum", "white-gold", "yellow-gold", "rose-gold"], RING_SIZES),
        try_on=_tryon("finger", "hand", {"type": "ring", "setting": "solitaire", "bandWidthMm": 2.0,
                                          "bandThicknessMm": 1.7, "stoneMm": 6.4, "gem": "diamond",
                                          "finger": "ring"}),
    ),
    Product(
        id="rg-halo",
        name="Halo Ruby Cocktail Ring",
        category="rings",
        collection="Heritage",
        material="18k Gold, Ruby, Diamonds",
        colour="Rose",
        price=6100,
        description="A vivid oval-cut ruby framed by a halo of pavé diamonds.",
        details=["2.1 ct ruby", "Halo of 18 diamonds", "2.4 mm band"],
        tags=["coloured-stone", "evening", "statement"],
        variants=_variants("rg-halo", 6100, ["rose-gold", "yellow-gold", "white-gold"], RING_SIZES),
        try_on=_tryon("finger", "hand", {"type": "ring", "setting": "halo", "bandWidthMm": 2.4,
                                          "bandThicknessMm": 1.8, "stoneMm": 7.0, "gem": "ruby",
                                          "accentGem": "diamond", "finger": "middle"}),
    ),
    Product(
        id="rg-eternite",
        name="Éternité Band",
        category="rings",
        collection="Constellation",
        material="18k Gold, Diamonds",
        colour="Yellow",
        price=3300,
        description="Brilliant diamonds set all the way around a slim band. It's made to be stacked.",
        details=["20 × 0.05 ct diamonds", "Shared-prong setting", "2.2 mm band"],
        tags=["diamond", "stackable", "everyday"],
        variants=_variants("rg-eternite", 3300, ["yellow-gold", "rose-gold", "white-gold", "platinum"], RING_SIZES),
        try_on=_tryon("finger", "hand", {"type": "ring", "setting": "eternity", "bandWidthMm": 2.2,
                                          "bandThicknessMm": 1.6, "stoneMm": 2.2, "gem": "diamond",
                                          "finger": "ring"}),
    ),
]

PRODUCT_INDEX: dict[str, Product] = {p.id: p for p in PRODUCTS}

CATEGORIES = [
    {"id": "bangles", "name": "Bangles & Bracelets", "tagline": "Sculpted to circle the wrist",
     "tracking_target": "Wrist & hand", "tracker": "MediaPipe Hand Landmarker"},
    {"id": "earrings", "name": "Earrings", "tagline": "Light that frames the face",
     "tracking_target": "Ears & facial contour", "tracker": "MediaPipe Face Landmarker"},
    {"id": "necklaces", "name": "Necklaces", "tagline": "Drawn along the collarbone",
     "tracking_target": "Neck & shoulders", "tracker": "MediaPipe Pose Landmarker"},
    {"id": "rings", "name": "Rings", "tagline": "Made for every gesture",
     "tracking_target": "Fingers & joints", "tracker": "MediaPipe Hand Landmarker"},
]
