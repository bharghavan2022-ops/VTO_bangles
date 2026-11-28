# Real-world fit references

Calibration data that makes the virtual try-on look the way jewellery actually sits on a body.
Instead of guessing "a bangle is about this much bigger than a wrist", we measure that in openly
licensed photos of real people wearing real bangles, then feed the numbers into the renderer.

## Layout

```
references/
  README.md                      this file
  run_job.ps1                    runs the pipeline stages in order
  jobs/
    fetch_references.py          1. download candidates from Wikimedia Commons (+ licence/attribution)
    contact_sheet.py             2. numbered contact sheet for review
    prepare_bench.py             3. publish usable photos to the dev bench
    (frontend /dev/calibrate)    4. run the studio's tracker + wrist measurement, draw rulers
    compute_calibration.py       5. readings → bangle-calibration.json + REPORT.md
  bangles/
    candidates.json              Commons file titles to evaluate            (committed)
    manifest.json                source, licence, author per image          (committed)
    annotations.json             review status + fit readings per image     (committed)
    bench_results.json           tracker output from /dev/calibrate         (committed)
    REPORT.md                    per-reference table + summary statistics   (committed)
    images/                      downloaded photos                          (git-ignored)
    contact_sheet.jpg            review sheet                               (git-ignored)
```

The images aren't committed. They belong to their authors under the licences recorded in
`manifest.json`, and `run_job.ps1` re-downloads them.

## Running the job

```powershell
.\references\run_job.ps1 -Set bangles            # stages 1–3, then prints the bench URL
# open http://localhost:3000/dev/calibrate, read each bangle off the rulers into annotations.json,
# save window.__bench to bench_results.json, then:
.\references\run_job.ps1 -Set bangles -Compute  # stage 5
```

## How a reading works

Every number is a ratio to the wrist itself, so references from any camera, distance or person can be
pooled. The unit is **W**, the wrist width predicted from the hand's landmarks (knuckle breadth and hand
length). The renderer sizes bangles in the same unit, and bangles covering the wrist can't corrupt it.

* **Bench reading** (hand detected): on `/dev/calibrate`, read the bangle nearest the hand off two rulers
  * cyan, across the wrist → outer left/right edges → `span: [l, r]`
  * magenta, along the forearm from the wrist crease → centre → `center_along`
  * optional `tube`: apparent metal thickness
* **Grid reading** (no hand in frame): on `review/<id>.jpg`, read pixels → `px: {wrist, bangle_outer, …}`,
  relative to the *visible* wrist. Converted to W with `_visible_to_W` (skin-measured ÷ landmark-predicted
  width on bare wrists, about 0.9).

Each usable reference also has a **`fit` style**, because the data shows two distinct behaviours:

| style  | what real photos show                                     | renderer uses it when      |
|--------|-----------------------------------------------------------|----------------------------|
| single | worn close to the wrist bone, about 1.17× the visible wrist | one bangle is worn         |
| stack  | looser, slid down against the hand                        | two or more are layered    |

The renderer takes the per-style medians (`outerToWrist`, `centerAlongWrist`) and sizes the bangle from
whichever is larger: the landmark W, or the skin-measured wrist converted to W. Landmark W shrinks when the
hand tilts away from the camera, and a bangle must never render smaller than the wrist it's on. The
skin-scan also re-centres the bangle on the real wrist, because the landmark anchor is often off to one side.

## Adding more references

Add Commons titles to `bangles/candidates.json` and run the job again. Already-downloaded files are
skipped. Prefer close-ups of a single bangle on a bare wrist, from the back or the palm side, with
the hand visible so the tracker can find it.
