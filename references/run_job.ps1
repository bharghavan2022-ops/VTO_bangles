# Fit-reference calibration job. See references/README.md.
param(
  [string]$Set = "bangles",
  [switch]$Compute
)
$ErrorActionPreference = "Stop"
$repo = Split-Path $PSScriptRoot -Parent
$py = Join-Path $repo "backend\.venv\Scripts\python.exe"
$jobs = Join-Path $PSScriptRoot "jobs"

if ($Compute) {
  & $py -I (Join-Path $jobs "compute_calibration.py") $Set
  Write-Host "`nWrote frontend/features/render/bangle-calibration.json and references/$Set/REPORT.md"
  exit 0
}

Write-Host "== 1. fetch references"; & $py -I (Join-Path $jobs "fetch_references.py") $Set
Write-Host "== 2. contact sheet";    & $py -I (Join-Path $jobs "contact_sheet.py") $Set
if (Test-Path (Join-Path $PSScriptRoot "$Set\annotations.json")) {
  Write-Host "== 3. prepare bench"; & $py -I (Join-Path $jobs "prepare_bench.py") $Set
  Write-Host "`n== 4. open http://localhost:3000/dev/calibrate (dev server must be running)"
} else {
  Write-Host "`nReview references/$Set/contact_sheet.jpg, then create references/$Set/annotations.json and run again."
}
