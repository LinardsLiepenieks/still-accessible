import { useEffect, useState } from "react";
import type { AgentInfo } from "../../../src/shared/types.ts";
import { AppShell } from "../components/AppShell/AppShell.tsx";
import { BackLink } from "../components/BackLink/BackLink.tsx";
import { Button } from "../components/Button/Button.tsx";
import { Sidebar } from "../components/Sidebar/Sidebar.tsx";
import { api } from "../lib/api.ts";
import { useExperiments } from "../lib/experiments.tsx";
import "./pages.css";

/** The agents the harness drives: whether each CLI is installed and signed in, and its models. Sign-in happens in a terminal. */
export function AgentsPage() {
  const { experiments } = useExperiments();
  const [agents, setAgents] = useState<AgentInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = (fresh: boolean) => api.agents(fresh).then(setAgents, (e) => setError(String(e.message ?? e)));

  useEffect(() => void load(false), []);

  return (
    <AppShell sidebar={<Sidebar experiments={experiments} page="agents" />}>
      <BackLink to="/">Experiments</BackLink>
      <h1 className="page-h1">Agents</h1>
      <p>Each agent is its vendor's CLI at its default settings, on your own subscription. To sign in, run <code>claude</code> or <code>codex login</code> in a terminal, then check again.</p>
      {error && <p role="alert" className="page-error">{error}</p>}
      {agents?.map((a) => (
        <section key={a.id} className="agent-card" aria-labelledby={`agent-${a.id}`}>
          <h2 id={`agent-${a.id}`}>{a.label}</h2>
          <p>
            {a.version === null ? "Not installed." : a.signedIn ? `Signed in${a.account ? `: ${a.account}` : ""}.` : "Installed, not signed in."}
            {a.version && <span className="mono"> · {a.version}</span>}
          </p>
          <ul>
            {a.models.map((m) => (
              <li key={m.id}>{m.label} <span className="mono">({m.id})</span></li>
            ))}
          </ul>
        </section>
      ))}
      <Button onClick={() => void load(true)}>Check again</Button>
    </AppShell>
  );
}
