from pathlib import Path

from services.tat_runner import ROOT, run_tat_json_module
from simulation.state_injection import (
    build_runtime_injection,
    write_runtime_injection_file,
)


LIVE_RUNTIME_MODULE = "semantics/runtime/live-runtime.network.tat"


def get_runtime_injection() -> dict:
    return {
        "ok": True,
        "injection": build_runtime_injection(),
    }


def run_live_runtime() -> dict:
    injection_path = write_runtime_injection_file()
    relative_injection_path = str(injection_path.relative_to(ROOT))

    return run_tat_json_module(
        LIVE_RUNTIME_MODULE,
        injections={
            "runtimeState": relative_injection_path,
        },
    )

def run_dispatch_status_projection() -> dict:
    return run_tat_json_module(
        "semantics/projections/dispatch-status.projection.tat"
    )