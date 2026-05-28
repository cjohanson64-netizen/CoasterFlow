export default function DispatchFactsPanel({ liveState }) {
  const status = liveState.dispatchApplied
    ? "Dispatch Applied"
    : liveState.dispatchRequested
      ? "Dispatch Blocked"
      : "Idle";

  return (
    <div className="panel">
      <p className="eyebrow">Dispatch Facts</p>
      <h2>{status}</h2>
      <p>Requested: {String(liveState.dispatchRequested)}</p>
      <p>Candidate: {liveState.dispatchCandidateTrainId ?? "None"}</p>
      <p>Held Train Available: {String(liveState.heldTrainAvailable)}</p>
      <p>Station Exit Clear: {String(liveState.stationExitClear)}</p>
      <p>Lift Occupied: {String(liveState.liftOccupied)}</p>
    </div>
  );
}