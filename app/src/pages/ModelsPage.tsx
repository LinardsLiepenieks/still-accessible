import { useEffect, useState } from "react";
import type { KeyCheck, ProviderId, ProviderInfo } from "../../../src/shared/types.ts";
import { AppShell } from "../components/AppShell/AppShell.tsx";
import { BackLink } from "../components/BackLink/BackLink.tsx";
import { ProviderKeyField } from "../components/ProviderKeyField/ProviderKeyField.tsx";
import { Sidebar } from "../components/Sidebar/Sidebar.tsx";
import { api } from "../lib/api.ts";
import { useExperiments } from "../lib/experiments.tsx";

export function ModelsPage() {
  const { experiments } = useExperiments();
  const [providers, setProviders] = useState<ProviderInfo[] | null>(null);
  const [checks, setChecks] = useState<Partial<Record<ProviderId, KeyCheck>>>({});
  const [checking, setChecking] = useState<Partial<Record<ProviderId, boolean>>>({});
  const [error, setError] = useState<string | null>(null);

  async function check(id: ProviderId) {
    setChecking((c) => ({ ...c, [id]: true }));
    try {
      const result = await api.checkKey(id);
      setChecks((c) => ({ ...c, [id]: result }));
    } catch (e) {
      setChecks((c) => ({ ...c, [id]: { status: "unreachable", message: e instanceof Error ? e.message : String(e), models: [] } }));
    } finally {
      setChecking((c) => ({ ...c, [id]: false }));
    }
  }

  useEffect(() => {
    api.providers().then(
      (ps) => {
        setProviders(ps);
        ps.filter((p) => p.keySet && p.kind === "api-key").forEach((p) => void check(p.id));
      },
      (e) => setError(String(e.message ?? e)),
    );
  }, []);

  return (
    <AppShell sidebar={<Sidebar experiments={experiments} page="models" />}>
      <BackLink to="/">Experiments</BackLink>
      <h1 className="page-h1">Models and API keys</h1>
      {error && <p role="alert" className="page-error">{error}</p>}
      {providers?.map((p) => (
        <ProviderKeyField
          key={p.id}
          provider={p}
          check={checks[p.id] ?? null}
          checking={checking[p.id] ?? false}
          onCheck={() => void check(p.id)}
          onSave={async (key) => {
            const next = await api.setKey(p.id, key);
            setProviders((all) => all!.map((x) => (x.id === next.id ? next : x)));
            setChecks(({ [p.id]: _, ...rest }) => rest);
            if (next.keySet) await check(p.id);
          }}
        />
      ))}
    </AppShell>
  );
}
