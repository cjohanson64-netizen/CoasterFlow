from services.simulation_state import get_state
from simulation.runtime_pipeline import run_live_runtime, run_dispatch_status_projection
from simulation.segment_progression import get_segment_health


SEGMENT_LABELS = {
    "stationGraph": "Station",
    "liftGraph": "Lift Hill",
    "slideGraph": "Slide",
    "dropGraph": "Drop",
    "brakeRunGraph": "Brake Run",
}

def get_segment_occupancy(segment_id: str, trains: list[dict]) -> dict:
    occupying_train_ids = [
        train["id"]
        for train in trains
        if train["segment_id"] == segment_id
    ]

    blocked_approach_train_ids = [
        train["id"]
        for train in trains
        if train.get("blocked") and train.get("blocked_segment") == segment_id
    ]

    return {
        "occupied": len(occupying_train_ids) > 0,
        "occupancyCount": len(occupying_train_ids),
        "occupyingTrainIds": occupying_train_ids,
        "blockedApproachTrainIds": blocked_approach_train_ids,
    }

def build_segment(segment_id: str, label: str, active_segment: str, active_train: dict, trains: list[dict]) -> dict:
    segment_trains = [
        train for train in trains
        if train["segment_id"] == segment_id
    ]

    segment_speed = max([train["speed"] for train in segment_trains], default=0)
    segment_progress = max([train["progress"] for train in segment_trains], default=0)

    return {
        "id": segment_id,
        "label": label,
        "active": len(segment_trains) > 0,
        "progress": segment_progress,
        "speed": segment_speed,
        "health": get_segment_health(
            segment_id,
            speed=segment_speed,
            progress=segment_progress,
        ),
        **get_segment_occupancy(segment_id, trains),
    }

def build_snapshot() -> dict:
    simulation = get_state()
    live_runtime = run_live_runtime()

    runtime_data = live_runtime.get("data", {}) if live_runtime.get("ok") else {}
    networks = runtime_data.get("networks", {})
    live_network = networks.get("liveRuntimeNetwork", {})
    live_state = live_network.get("state", {})
    events = runtime_data.get("events", [])

    active_train = next(
        train for train in simulation["trains"]
        if train["id"] == simulation["active_train_id"]
    )

    active_segment = active_train["segment_id"]

    dispatch_projection = run_dispatch_status_projection()
    dispatch_data = (
        dispatch_projection.get("data", {})
        if dispatch_projection.get("ok")
        else {}
    )

    trains = simulation["trains"]

    segments = [
        build_segment(
            segment_id,
            SEGMENT_LABELS.get(segment_id, segment_id),
            active_segment,
            active_train,
            trains,
        )
        for segment_id in simulation["track_layout"]
    ]

    return {
        "ok": True,
        "simulation": simulation,
        "runtime": {
            "status": runtime_data.get("status"),
            "success": runtime_data.get("success"),
            "liveState": live_state,
        },
        "trackLayout": simulation["track_layout"],
        "activeTrain": active_train,
        "trains": simulation["trains"],
        "segments": segments,
        "events": events,
        "simulationEvents": simulation.get("events", [])[-50:],
        "dispatchProjection": {
            "ok": dispatch_projection.get("ok"),
            "status": dispatch_data.get("status"),
            "success": dispatch_data.get("success"),
            "projections": dispatch_data.get("projections", {}),
            "patterns": dispatch_data.get("patterns", {}),
            "graphs": dispatch_data.get("graphs", {}),
        },
    }