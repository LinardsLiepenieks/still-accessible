import { useState } from "react";
import type { KeyCheck, ProviderInfo } from "../../../../src/shared/types.ts";
import { Button } from "../Button/Button.tsx";
import "./ProviderKeyField.css";

interface Props {
  provider: ProviderInfo;
  onSave: (key: string) => Promise<void>;
  /** The last check of the key against the provider; null before the first. */
  check?: KeyCheck | null;
  checking?: boolean;
  onCheck?: () => void;
}

const STATUS: Record<KeyCheck["status"], string> = {
  ok: "Connected",
  invalid: "Invalid key",
  unreachable: "Can't reach provider",
  "no-key": "",
};

/** One provider's API key. The key goes to the server once; only a masked hint ever comes back. */
export function ProviderKeyField({ provider, onSave, check, checking, onCheck }: Props) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = `key-${provider.id}`;

  async function save(key: string) {
    setBusy(true);
    setError(null);
    try {
      await onSave(key);
      setValue("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  if (provider.kind === "claude-code") {
    return (
      <div className="pkey">
        <div className="pkey-head">
          <h2 className="pkey-name">{provider.label}</h2>
          <span className="pkey-env mono">claude CLI</span>
          {provider.keySet ? <span className="pkey-hint mono">{provider.keyHint ?? "signed in"}</span> : <span className="pkey-none">Not signed in</span>}
        </div>
        {!provider.keySet && (
          <p className="pkey-models">
            Install Claude Code and sign in with <code>claude</code> in a terminal, then reload. Runs use your claude.ai subscription, not an API key.
          </p>
        )}
        {provider.keySet && provider.models.length > 0 && <p className="pkey-models">{provider.models.map((m) => m.label).join(" · ")}</p>}
      </div>
    );
  }

  return (
    <div className="pkey">
      <div className="pkey-head">
        <label htmlFor={id} className="pkey-name">{provider.label}</label>
        <span className="pkey-env mono">{provider.envKey}</span>
        {provider.keySet ? <span className="pkey-hint mono">{provider.keyHint}</span> : <span className="pkey-none">No key</span>}
      </div>
      <form className="pkey-row" onSubmit={(e) => (e.preventDefault(), value.trim() && save(value))}>
        <input id={id} className="pkey-in mono" type="password" autoComplete="off" spellCheck={false} placeholder={provider.keySet ? "Replace key" : "Paste API key"} value={value} onChange={(e) => setValue(e.target.value)} />
        <Button type="submit" disabled={busy || !value.trim()}>Save</Button>
        {provider.keySet && <Button variant="text" disabled={busy} onClick={() => save("")}>Remove</Button>}
      </form>
      {provider.keySet && (
        <div className="pkey-check" aria-live="polite">
          {checking ? (
            <span className="pkey-status">Checking key…</span>
          ) : check && check.status !== "no-key" ? (
            <span className="pkey-status" data-status={check.status}>{STATUS[check.status]}{check.message && check.status !== "invalid" ? `: ${check.message}` : ""}</span>
          ) : null}
          {onCheck && !checking && <Button variant="text" onClick={onCheck}>Check again</Button>}
        </div>
      )}
      {provider.keySet && provider.models.length > 0 && (
        <p className="pkey-models">
          {provider.models.map((m, i) => {
            const missing = check?.status === "ok" && !check.models.find((x) => x.id === m.id)?.available;
            return (
              <span key={m.id}>
                {i > 0 && " · "}
                {missing ? <s title="Not available to this key">{m.label}</s> : m.label}
                {missing && <span className="sr"> (not available to this key)</span>}
              </span>
            );
          })}
        </p>
      )}
      {provider.models.length === 0 && <p className="pkey-models">No models for this provider yet.</p>}
      {error && <p className="pkey-err" role="alert">{error}</p>}
    </div>
  );
}
