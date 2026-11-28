# Starts the API on http://localhost:8000 (docs at /docs). Host 0.0.0.0 so phones on the LAN can reach it.
Set-Location $PSScriptRoot
if (-not (Test-Path .venv)) { python -m venv .venv; .venv\Scripts\python -m pip install -r requirements.txt }
.venv\Scripts\python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
