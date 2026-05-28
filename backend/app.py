from flask import Flask, jsonify, request
from flask_cors import CORS

from services.simulation_state import get_state
from services.tat_runner import run_tat_module
from simulation.runtime_pipeline import (
    get_runtime_injection,
    run_live_runtime,
)
from simulation.tick_engine import (
    advance_tick,
    dispatch_train,
    reset_simulation,
    start_simulation,
    stop_simulation,
    update_track_layout
)
from simulation.snapshot import build_snapshot
from simulation.auto_tick import (
    start_auto_tick,
    stop_auto_tick,
)

app = Flask(__name__)
CORS(app)


@app.get("/api/state")
def api_state():
    return jsonify(get_state())


@app.post("/api/tick")
def api_tick():
    return jsonify(advance_tick())

@app.get("/api/tat/runtime")
def api_tat_runtime():
    result = run_tat_module("semantics/networks/coaster-runtime.network.tat")
    return jsonify(result)


@app.get("/api/tat/dashboard")
def api_tat_dashboard():
    result = run_tat_module("semantics/projections/coaster-dashboard.projection.tat")
    return jsonify(result)

@app.get("/api/tat/injection")
def api_tat_injection():
    return jsonify(get_runtime_injection())

@app.get("/api/tat/live-runtime")
def api_tat_live_runtime():
    try:
        result = run_live_runtime()
        return jsonify(result)
    except Exception as error:
        return jsonify({
            "ok": False,
            "error": str(error),
            "type": type(error).__name__,
        }), 500
    
@app.get("/api/health")
def api_health():
    return jsonify({
        "ok": True,
        "service": "roller-coaster-simulator",
    })

@app.get("/api/snapshot")
def api_snapshot():
    return jsonify(build_snapshot())

@app.post("/api/start")
def api_start():
    return jsonify(start_simulation())


@app.post("/api/stop")
def api_stop():
    return jsonify(stop_simulation())

@app.post("/api/reset")
def api_reset():
    return jsonify(reset_simulation())

@app.post("/api/dispatch")
def api_dispatch():
    return jsonify(dispatch_train())

@app.post("/api/auto-start")
def api_auto_start():
    return jsonify(start_auto_tick())

@app.post("/api/auto-stop")
def api_auto_stop():
    return jsonify(stop_auto_tick())

@app.post("/api/track-layout")
def api_track_layout():
    payload = request.get_json(silent=True) or {}
    track_layout = payload.get("track_layout")

    if not isinstance(track_layout, list):
        return jsonify({
            "ok": False,
            "error": "track_layout must be a list",
        }), 400

    return jsonify(update_track_layout(track_layout))

if __name__ == "__main__":
    app.run(port=5050, debug=True, use_reloader=False)