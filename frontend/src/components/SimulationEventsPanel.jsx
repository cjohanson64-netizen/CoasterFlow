export default function SimulationEventsPanel({ events }) {
  return (
    <section className="panel">
      <p className="eyebrow">Simulation Events</p>
      {events.length === 0 ? (
        <p>No simulation events yet.</p>
      ) : (
        events.slice(-5).map((event, index) => (
          <p key={index}>
            Tick {event.tick}: {event.from ?? event.trainId} →{" "}
            {event.to ?? event.blockedSegment ?? event.type}
          </p>
        ))
      )}
    </section>
  );
}