export default function SummaryGrid({ snapshot }) {
  return (
    <section className="summary-grid">
      <div className="panel train-status-panel">
        <p className="eyebrow">Train Status</p>
        <div className="train-status-grid">
          {snapshot.trains.map((train) => (
            <article key={train.id} className="train-status-card">
              <h2>{train.id}</h2>
              <p>Segment: {train.segment_id}</p>
              <p>Speed: {train.speed}</p>
              <p>Progress: {(train.progress * 100).toFixed(1)}%</p>
              <p>Held: {String(train.held)}</p>
              <p>Blocked: {String(train.blocked)}</p>
              {train.blocked && <p>Blocked Segment: {train.blocked_segment}</p>}
            </article>
          ))}
        </div>
      </div>

      <div className="panel">
        <p className="eyebrow">Runtime</p>
        <h2>{snapshot.runtime.status}</h2>
        <p>Running: {String(snapshot.runtime.liveState.running)}</p>
        <p>Station Hold: {String(snapshot.runtime.liveState.stationHold)}</p>
        <p>Flow Healthy: {String(snapshot.runtime.liveState.flowHealthy)}</p>
      </div>
    </section>
  );
}