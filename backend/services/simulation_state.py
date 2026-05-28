from dataclasses import asdict, dataclass


@dataclass
class TrainState:
    id: str
    segment_id: str
    progress: float
    speed: float
    elapsed_time: float
    held: bool = False
    blocked: bool = False
    blocked_segment: str | None = None


@dataclass
class SimulationState:
    tick: int
    running: bool
    station_hold: bool
    active_train_id: str
    trains: list[TrainState]
    events: list
    dispatch_facts: dict
    track_layout: list[str]


state = SimulationState(
    tick=0,
    running=False,
    station_hold=True,
    active_train_id="trainA",
    track_layout = [
        "stationGraph",
        "liftGraph",
        "slideGraph",
        "dropGraph",
        "brakeRunGraph",
    ],
    trains=[
        TrainState(
            id="trainA",
            segment_id="stationGraph",
            progress=0.0,
            speed=0.0,
            elapsed_time=0.0,
            held=True,
        ),
        TrainState(
            id="trainB",
            segment_id="stationGraph",
            progress=0.0,
            speed=0.0,
            elapsed_time=0.0,
            held=True,
        ),
    ],
    dispatch_facts={},
    events=[],
)


def get_active_train() -> TrainState:
    for train in state.trains:
        if train.id == state.active_train_id:
            return train

    return state.trains[0]


def get_state() -> dict:
    return asdict(state)