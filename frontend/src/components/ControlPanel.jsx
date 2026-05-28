export default function ControlPanel({ onAction }) {
  return (
    <section className="controls">
      <button onClick={() => onAction("start")}>Start</button>
      <button onClick={() => onAction("dispatch")}>Dispatch</button>
      <button onClick={() => onAction("tick")}>Tick</button>
      <button onClick={() => onAction("auto-start")}>Auto Start</button>
      <button onClick={() => onAction("auto-stop")}>Auto Stop</button>
      <button onClick={() => onAction("reset")}>Reset</button>
    </section>
  );
}