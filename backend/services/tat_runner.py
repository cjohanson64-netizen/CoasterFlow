import json
import subprocess
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]

RUNNER = ROOT / "tat-library" / "run-module.ts"
JSON_RUNNER = ROOT / "tat-library" / "run-module-json.ts"


def _parse_result(result: subprocess.CompletedProcess[str]) -> dict:
    if result.returncode != 0:
        return {
            "ok": False,
            "stdout": result.stdout,
            "stderr": result.stderr,
        }

    try:
        return {
            "ok": True,
            "data": json.loads(result.stdout),
        }
    except json.JSONDecodeError:
        return {
            "ok": True,
            "raw": result.stdout,
        }


def run_tat_module(module_path: str) -> dict:
    result = subprocess.run(
        ["npx", "tsx", str(RUNNER), module_path, "--json"],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )

    return _parse_result(result)


def run_tat_json_module(
    module_path: str,
    injections: dict[str, str] | None = None,
) -> dict:
    command = [
        "npx",
        "tsx",
        str(JSON_RUNNER),
        module_path,
    ]

    for hook_ref, file_path in (injections or {}).items():
        command.extend(["--inject", f"{hook_ref}={file_path}"])

    try:
        result = subprocess.run(
            command,
            cwd=ROOT,
            capture_output=True,
            text=True,
            timeout=30,
        )
    except Exception as error:
        return {
            "ok": False,
            "error": str(error),
            "command": command,
        }

    parsed = _parse_result(result)
    parsed["command"] = command
    parsed["returncode"] = result.returncode
    return parsed