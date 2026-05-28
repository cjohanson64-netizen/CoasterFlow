import CoasterFlowLogo from "../assets/CoasterFlow-Logo.svg";

export default function DashboardHeader({ snapshot }) {
  return (
    <header className="dashboard-header">
      <img className="coasterflow-logo" src={CoasterFlowLogo} alt="CoasterFlow Logo" />
      <div className="status-pill">Tick {snapshot.simulation.tick}</div>
    </header>
  );
}