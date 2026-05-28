from pathlib import Path

from services.simulation_state import get_state


ROOT = Path(__file__).resolve().parents[2]
GENERATED_DIR = ROOT / "backend" / "generated"
RUNTIME_INJECTION_FILE = GENERATED_DIR / "runtime.py"


def get_active_train(sim: dict) -> dict:
    return next(
        train for train in sim["trains"]
        if train["id"] == sim["active_train_id"]
    )


def build_runtime_injection() -> str:
    sim = get_state()
    train = get_active_train(sim)

    dispatch = sim.get("dispatch_facts", {})

    candidate_train_id = dispatch.get("candidateTrainId")
    candidate_train_value = (
      f'"{candidate_train_id}"'
      if candidate_train_id is not None
      else "null"
    )

    return f"""
-> @graft(state) {{
  tick: {sim["tick"]},
  running: {str(sim["running"]).lower()},
  stationHold: {str(sim["station_hold"]).lower()},
  activeTrainId: "{train["id"]}",
  activeSegment: "{train["segment_id"]}",
  trainProgress: {train["progress"]},
  elapsedTime: {train["elapsed_time"]},
  dispatchRequested: {str(dispatch.get("dispatchRequested", False)).lower()},
  dispatchCandidateTrainId: {candidate_train_value},
  heldTrainAvailable: {str(dispatch.get("heldTrainAvailable", False)).lower()},
  stationExitClear: {str(dispatch.get("stationExitClear", True)).lower()},
  liftOccupied: {str(dispatch.get("liftOccupied", False)).lower()},
  dispatchApplied: {str(dispatch.get("dispatchApplied", False)).lower()},
}}
-> @update(state) {{
  currentSpeed: {train["speed"]},
}}
""".strip()

def write_runtime_injection_file() -> Path:
    GENERATED_DIR.mkdir(parents=True, exist_ok=True)
    RUNTIME_INJECTION_FILE.write_text(build_runtime_injection(), encoding="utf-8")
    return RUNTIME_INJECTION_FILE
