from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from .schema import History, Queue, Plan, Roster
from .forecast import forecast
from .service import compare
from .roster import solve
from .planning import plan
import json

ROOT = Path(__file__).resolve().parents[1]
app = FastAPI(title="Optima", version="0.1.0")


@app.exception_handler(ValueError)
async def invalid(request: Request, exc: ValueError):
    return JSONResponse(status_code=422, content={"detail": str(exc)})


@app.get("/api/demo")
def demo():
    return json.loads((ROOT / "data/demo.json").read_text(encoding="utf-8"))


@app.post("/api/forecast")
def predict(body: History):
    return forecast(body)


@app.post("/api/queue")
def simulate(body: Queue):
    return compare(body)


@app.post("/api/plan")
def evaluate(body: Plan):
    return plan(body)


@app.post("/api/schedule")
def optimize(body: Roster):
    return solve(body)


if (ROOT / "frontend/dist").exists():
    app.mount("/", StaticFiles(directory=ROOT / "frontend/dist", html=True), name="web")
