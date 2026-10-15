import { AppShell } from "../components/AppShell/AppShell.tsx";
import { BackLink } from "../components/BackLink/BackLink.tsx";
import { Sidebar } from "../components/Sidebar/Sidebar.tsx";
import { useExperiments } from "../lib/experiments.tsx";
import "./pages.css";

/** Any address the app doesn't have, inside the app instead of the router's developer screen. */
export function NotFoundPage() {
  const { experiments } = useExperiments();
  return (
    <AppShell sidebar={<Sidebar experiments={experiments} />}>
      <BackLink to="/">Experiments</BackLink>
      <h1 className="page-h1">Page not found</h1>
      <p className="page-muted">There's nothing at this address. The experiments and their runs are on the Experiments page.</p>
    </AppShell>
  );
}
