import { Dashboard } from "../components/Dashboard/Dashboard.tsx";
import { useExperiments } from "../lib/experiments.tsx";

export function ExperimentsPage() {
  const { experiments, error } = useExperiments();
  return (
    <>
      {error && <p role="alert" className="page-error">Couldn't load experiments: {error}</p>}
      <Dashboard experiments={experiments} />
    </>
  );
}
