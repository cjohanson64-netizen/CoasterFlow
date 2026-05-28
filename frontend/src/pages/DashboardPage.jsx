import { useEffect, useState } from "react";
import { fetchSnapshot, postAction } from "../api/snapshotApi";
import DashboardHeader from "../components/DashboardHeader";
import ControlPanel from "../components/ControlPanel";
import SummaryGrid from "../components/SummaryGrid";
import DispatchFactsPanel from "../components/DispatchFactsPanel";
import SegmentGrid from "../components/SegmentGrid";
import SimulationEventsPanel from "../components/SimulationEventsPanel";
import TrackBuilderPanel from "../components/TrackBuilderPanel";
import "../styles/dashboard.css";

export default function DashboardPage() {
  const [snapshot, setSnapshot] = useState(null);

  async function loadSnapshot() {
    const data = await fetchSnapshot();
    setSnapshot(data);
  }

  async function handleAction(route) {
    await postAction(route);
    await loadSnapshot();
  }

  useEffect(() => {
    loadSnapshot();
    const interval = setInterval(loadSnapshot, 1000);
    return () => clearInterval(interval);
  }, []);

  if (!snapshot) return <main className="dashboard-page">Loading...</main>;

  return (
    <main className="dashboard-page">
      <DashboardHeader snapshot={snapshot} />
      <ControlPanel onAction={handleAction} />
      <SummaryGrid snapshot={snapshot} />
      <DispatchFactsPanel liveState={snapshot.runtime.liveState} />
      <SegmentGrid segments={snapshot.segments} trains={snapshot.trains} />
      <TrackBuilderPanel snapshot={snapshot} onRefresh={loadSnapshot} />
      <SimulationEventsPanel events={snapshot.simulationEvents} />
    </main>
  );
}