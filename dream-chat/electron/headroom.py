"""Read-only status for the local desktop. No controller launch, lease or load."""
import datetime, hashlib, importlib.util, json, math, os, shutil, sys
from pathlib import Path

PIN = "4d12facf8398f254e9acf42dfd94894229ea2f81459d3211049a5e59b890a66c"
ROOT = Path(__file__).resolve().parent
source = ROOT / "lab_service.py"
if source.resolve() != source or source.stat().st_nlink != 1 or hashlib.sha256(source.read_bytes()).hexdigest() != PIN:
    raise RuntimeError("Local guard changed")
spec = importlib.util.spec_from_file_location("approved_guard", source)
guard = importlib.util.module_from_spec(spec)
spec.loader.exec_module(guard)

def sample():
    if os.name != "nt" or os.getenv("CUDA_VISIBLE_DEVICES") != "-1":
        raise RuntimeError("Read-only Windows check required")
    snapshot = guard.workstation()
    try:
        guard.no_contender()
        contender = False
    except RuntimeError as error:
        contender = True if str(error) == "Another local job is active or waiting" else None
    # Read the existing named object only. Never create, wait, acquire or release.
    owner = guard.ps("-Command", r"""
    $ErrorActionPreference='Stop'
    $m=$null
    try{
      $exists=[Threading.Mutex]::TryOpenExisting('Local\CedarNativeE2E',[ref]$m)
      $exists|ConvertTo-Json -Compress
    }finally{if($m){$m.Dispose()}}
    """)
    disk = math.floor(shutil.disk_usage(guard.ROOT).free / 2**30 * 1000) / 1000
    try:
        guard.qualify(snapshot)
        passed = True
    except (RuntimeError, TypeError, ValueError, KeyError):
        passed = False
    # Return a small projection. No process names, paths or model text.
    gpu = snapshot.get("gpu") or {}
    return dict(sample=snapshot.get("checkedAt"), admission=passed, controller=PIN, owner=owner,
        contender=contender, disk=disk, runway=snapshot.get("secondsUntilQwen"), ready=snapshot.get("qwenState")=="Ready",
        pause=snapshot.get("pause"), hold=snapshot.get("gpuHealthHold"), game=snapshot.get("godotRunning"),
        used=gpu.get("usedMiB"), total=gpu.get("totalMiB"), utilization=gpu.get("utilizationPct"))

if __name__ == "__main__":
    if sys.argv[1:] != ["--sample"]:
        raise SystemExit(2)
    print(json.dumps(sample(), allow_nan=False))
