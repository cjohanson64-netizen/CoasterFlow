-> @graft(state) {
  tick: 0,
  running: false,
  stationHold: true,
  activeTrainId: "trainA",
  activeSegment: "stationGraph",
  trainProgress: 0.0,
  elapsedTime: 0.0,
  dispatchRequested: true,
  dispatchCandidateTrainId: "trainA",
  heldTrainAvailable: true,
  stationExitClear: true,
  liftOccupied: false,
  dispatchApplied: true,
}
-> @update(state) {
  currentSpeed: 0.0,
}