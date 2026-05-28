import threading
import time

from simulation.tick_engine import advance_tick
from services.simulation_state import get_state


_tick_thread = None
_running = False


def auto_tick_loop():
    global _running

    while _running:
        state = get_state()

        if state["running"]:
            advance_tick()

        time.sleep(1)


def start_auto_tick():
    global _tick_thread, _running

    if _running:
        return {"ok": True, "message": "already running"}

    _running = True

    _tick_thread = threading.Thread(
        target=auto_tick_loop,
        daemon=True,
    )

    _tick_thread.start()

    return {"ok": True, "message": "auto tick started"}


def stop_auto_tick():
    global _running

    _running = False

    return {"ok": True, "message": "auto tick stopped"}