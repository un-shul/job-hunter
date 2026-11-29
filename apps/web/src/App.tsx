import { HealthPanel } from "./features/system/HealthPanel";

export function App() {
  return (
    <main className="page">
      <header className="page-header">
        <h1>Job Hunter</h1>
        <p className="muted">Phase 0: foundations. Discovery comes next.</p>
      </header>
      <HealthPanel />
    </main>
  );
}
