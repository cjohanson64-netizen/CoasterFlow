DEFAULT_TRACK_LAYOUT = [
    "stationGraph",
    "liftGraph",
    "slideGraph",
    "dropGraph",
    "brakeRunGraph",
]

SEGMENT_DURATIONS = {
    "stationGraph": 34,
    "liftGraph": 25,
    "slideGraph": 17,
    "dropGraph": 13,
    "brakeRunGraph": 25,
}

BASE_HEALTH = {
    "stationGraph": 100,
    "liftGraph": 95,
    "slideGraph": 90,
    "dropGraph": 82,
    "brakeRunGraph": 97,
}

IDEAL_SPEEDS = {
    "stationGraph": 3.0,
    "liftGraph": 5.0,
    "slideGraph": 8.0,
    "dropGraph": 12.0,
    "brakeRunGraph": 4.0,
}

DISPATCH_ROLLOUT_SPEED = 3.0

def get_next_segment(
    current_segment_id: str,
    track_layout: list[str] | None = None,
) -> str:
    layout = track_layout or DEFAULT_TRACK_LAYOUT

    if current_segment_id not in layout:
        return layout[0]

    current_index = layout.index(current_segment_id)
    next_index = (current_index + 1) % len(layout)

    return layout[next_index]


def get_segment_speed(segment_id: str) -> float:
    return IDEAL_SPEEDS.get(segment_id, 3.0)

def get_progress_step(speed: float) -> float:
    return max(0.01, speed / 100)

def get_progress_step_for_segment(segment_id: str) -> float:
    duration = SEGMENT_DURATIONS.get(segment_id, 20)
    return 1 / duration

def get_segment_health(
    segment_id: str,
    speed: float = 0.0,
    progress: float = 0.0,
    active: bool = False,
) -> int:
    base = BASE_HEALTH.get(segment_id, 100)

    if not active:
        return base

    ideal_speed = IDEAL_SPEEDS.get(segment_id, 5.0)
    speed_penalty = abs(speed - ideal_speed) * 2

    end_of_segment_penalty = 1 if progress > 0.9 else 0

    health = base - speed_penalty - end_of_segment_penalty

    return max(0, min(100, int(health)))