export default function SegmentCard({ segment, trains }) {
  const maxProgress = Math.max(
    0,
    ...trains.map((train) => train.progress)
  );

  return (
    <article className={`segment-card ${trains.length > 0 ? "active" : ""}`}>
      <div className="segment-card-header">
        <h3>{segment.label}</h3>
        <span>{segment.health}%</span>
      </div>

      <div className="progress-track">
        <div
          className="progress-fill"
          style={{ width: `${maxProgress * 100}%` }}
        />
      </div>

      <div className="train-badges">
        {trains.map((train) => (
          <span
            key={train.id}
            className={`train-badge ${train.held ? "held" : ""} ${
              train.blocked ? "blocked" : ""
            }`}
          >
            {train.id}{" "}
            {train.blocked
              ? `Blocked → ${train.blocked_segment}`
              : train.held
                ? "Held"
                : `${(train.progress * 100).toFixed(0)}%`}
          </span>
        ))}
      </div>

      <p>Occupied: {segment.occupied ? "Yes" : "No"}</p>

      {segment.blockedApproachTrainIds.length > 0 && (
        <p className="warning-text">
          Blocked approach: {segment.blockedApproachTrainIds.join(", ")}
        </p>
      )}

      <p>Speed: {segment.speed}</p>
    </article>
  );
}