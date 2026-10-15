import { Dashboard } from "../components/Dashboard/Dashboard.tsx";
import { useExperiments } from "../lib/experiments.tsx";
import { useModelLabels } from "../lib/models.ts";

export function ExperimentsPage() {
  const { experiments, error } = useExperiments();
  const labels = useModelLabels();
  return (
    <>
      {error && <p role="alert" className="page-error">Couldn't load experiments: {error}</p>}
      <Dashboard experiments={experiments} modelLabel={labels.short} />
    </>
  );
}
