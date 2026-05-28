from simulation.segment_progression import (
    get_next_segment,
    get_progress_step_for_segment,
    get_segment_speed,
)
from services.simulation_state import get_active_train, get_state, state

def get_station_trains() -> list:
    return [
        train for train in state.trains
        if train.segment_id == "stationGraph"
    ]


def get_held_station_train():
    for train in state.trains:
        if train.segment_id == "stationGraph" and train.held:
            return train

    return None


def is_station_exit_clear() -> bool:
    return all(
        train.segment_id != "liftGraph"
        for train in state.trains
    )

def is_segment_occupied(segment_id: str, excluding_train_id=None):
    for train in state.trains:
        if train.id == excluding_train_id:
            continue

        if train.segment_id == segment_id:
            return True

    return False

def sync_speed_to_segment(train=None) -> None:
    active_train = train or get_active_train()

    if active_train.segment_id == "stationGraph" and active_train.held:
        active_train.speed = 0.0
        return

    active_train.speed = get_segment_speed(active_train.segment_id)


def start_simulation() -> dict:
    state.running = True
    return get_state()


def stop_simulation() -> dict:
    state.running = False
    return get_state()

def set_dispatch_facts(
    *,
    requested: bool,
    candidate_train_id=None,
    held_train_available: bool,
    station_exit_clear: bool,
    lift_occupied: bool,
    dispatch_applied: bool,
) -> None:
    state.dispatch_facts = {
        "dispatchRequested": requested,
        "candidateTrainId": candidate_train_id,
        "heldTrainAvailable": held_train_available,
        "stationExitClear": station_exit_clear,
        "liftOccupied": lift_occupied,
        "dispatchApplied": dispatch_applied,
        "tick": state.tick,
    }

def dispatch_train() -> dict:
    train = get_held_station_train()
    station_exit_clear = is_station_exit_clear()
    lift_occupied = is_segment_occupied("liftGraph")

    if train is None:
        set_dispatch_facts(
            requested=True,
            candidate_train_id=None,
            held_train_available=False,
            station_exit_clear=station_exit_clear,
            lift_occupied=lift_occupied,
            dispatch_applied=False,
        )
        return get_state()

    if not station_exit_clear or lift_occupied:
        set_dispatch_facts(
            requested=True,
            candidate_train_id=train.id,
            held_train_available=True,
            station_exit_clear=station_exit_clear,
            lift_occupied=lift_occupied,
            dispatch_applied=False,
        )
        return get_state()

    train.held = False
    state.active_train_id = train.id
    state.station_hold = any(
        station_train.held
        for station_train in get_station_trains()
    )

    sync_speed_to_segment(train)

    set_dispatch_facts(
        requested=True,
        candidate_train_id=train.id,
        held_train_available=True,
        station_exit_clear=True,
        lift_occupied=False,
        dispatch_applied=True,
    )

    return get_state()

def reset_simulation() -> dict:
    state.tick = 0
    state.running = False
    state.station_hold = True
    state.active_train_id = "trainA"

    for index, train in enumerate(state.trains):
        train.segment_id = "stationGraph"
        train.progress = 0.0
        train.speed = 0.0
        train.elapsed_time = 0.0
        train.held = True
        train.blocked = False
        train.blocked_segment = None

    state.events.clear()
    return get_state()

def update_track_layout(track_layout: list[str]) -> dict:
    if "stationGraph" not in track_layout:
        return {
            **get_state(),
            "error": "track_layout must include stationGraph",
        }

    if len(track_layout) < 2:
        return {
            **get_state(),
            "error": "track_layout must include at least two segments",
        }

    state.track_layout = track_layout
    reset_simulation()

    return get_state()


def advance_tick() -> dict:
    state.tick += 1

    if not state.running:
        return get_state()

    for train in state.trains:
        if train.segment_id == "stationGraph" and train.held:
            continue

        train.blocked = False
        train.blocked_segment = None

        train.elapsed_time += 1
        sync_speed_to_segment(train)

        train.progress += get_progress_step_for_segment(train.segment_id)

        if train.progress < 1.0:
            continue

        previous_segment = train.segment_id
        next_segment = get_next_segment(
            previous_segment,
            state.track_layout,
        )

        if is_segment_occupied(next_segment, excluding_train_id=train.id):
            train.progress = 1.0
            train.speed = 0.0
            train.blocked = True
            train.blocked_segment = next_segment

            state.events.append({
                "type": "train_blocked",
                "trainId": train.id,
                "from": previous_segment,
                "blockedSegment": next_segment,
                "tick": state.tick,
            })

            continue

        train.segment_id = next_segment
        train.blocked = False
        train.blocked_segment = None
        train.progress = 0.0
        train.elapsed_time = 0.0

        if train.segment_id == "stationGraph":
            train.held = True
            train.speed = 0.0
        else:
            sync_speed_to_segment(train)

        state.events.append({
            "type": "segment_transition",
            "trainId": train.id,
            "from": previous_segment,
            "to": next_segment,
            "tick": state.tick,
        })

    state.station_hold = any(
        train.segment_id == "stationGraph" and train.held
        for train in state.trains
    )

    return get_state()