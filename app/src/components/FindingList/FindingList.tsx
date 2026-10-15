import type { EngineAudit, EngineId, Finding, TurnAudit, ViolationChange } from "../../../../src/shared/types.ts";
import "./FindingList.css";

export const ENGINE_NAMES: Record<EngineId, string> = {
  axe: "axe-core",
  htmlcs: "HTML_CodeSniffer",
  ibm: "IBM Equal Access",
  semantic: "Semantic checks",
};

interface Row {
  criterion: string;
  element: string;
  html: string;
  messages: string[];
  rules: string[];
  engines: EngineId[];
}

/** Counted violations, one row per criterion × element, with every engine and rule that found it. */
function rowsOf(audits: EngineAudit[]): Row[] {
  const rows = new Map<string, Row>();
  for (const f of audits.flatMap((a) => a.findings)) {
    if (f.kind !== "violation" || f.criterion === null) continue;
    const key = `${f.criterion}|${f.element}`;
    const row = rows.get(key) ?? { criterion: f.criterion, element: f.element, html: f.html, messages: [], rules: [], engines: [] };
    if (!row.rules.includes(f.rule)) row.rules.push(f.rule);
    if (!row.engines.includes(f.engine)) row.engines.push(f.engine);
    if (!row.messages.includes(f.message)) row.messages.push(f.message);
    rows.set(key, row);
  }
  const num = (c: string) => c.split(".").map(Number);
  return [...rows.values()].sort((a, b) => {
    const [x, y] = [num(a.criterion), num(b.criterion)];
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || a.element.localeCompare(b.element);
  });
}

/** What a violation is compared with the turn before. */
function stateLabel(c: ViolationChange): string {
  if (c.state === "unchanged") return `carried from turn ${c.since}`;
  if (c.state === "new-element") return "new, on a new element";
  if (c.state === "new-existing") return "new, on an element that was there";
  return c.state === "fixed" ? "fixed" : "gone with its element";
}

const notCounted = (audits: EngineAudit[], kind: Finding["kind"]) => audits.flatMap((a) => a.findings).filter((f) => f.kind === kind).length;

/**
 * A turn's violations under its page: criterion, what's wrong, the element,
 * the engines that found it and whether it was carried from an earlier turn,
 * then what went since the turn before, what wasn't counted, what the page
 * tried to load from outside, its script errors, and which engines ran.
 */
export function FindingList({ audit }: { audit: TurnAudit }) {
  const ran = audit.engines;
  if (ran.length === 0) return <p className="flist-muted">Waiting for the audit.</p>;
  const rows = rowsOf(ran.filter((a) => a.status === "ok"));
  const review = notCounted(ran, "review");
  const best = notCounted(ran, "best-practice");
  const outside = notCounted(ran, "out-of-scope");
  const notices = ran.reduce((n, a) => n + (a.notices ?? 0), 0);
  const external = [...new Set(ran.flatMap((a) => a.externalRequests))];
  const errors = [...new Set(ran.flatMap((a) => a.pageErrors))];
  const identity = audit.identity?.status === "ok" ? audit.identity : null;
  const stateOf = new Map((identity?.violations ?? []).filter((c) => c.state !== "fixed" && c.state !== "removed").map((c) => [`${c.criterion}|${c.element}`, c]));
  const gone = (identity?.violations ?? []).filter((c) => c.state === "fixed" || c.state === "removed");
  const prev = audit.turn - 1;

  return (
    <div className="flist">
      {typeof audit.cell === "number" && rows.length === 0 && <p className="flist-muted">No violations found.</p>}
      {rows.length > 0 && (
        <ul className="flist-rows">
          {rows.map((r) => {
            const change = stateOf.get(`${r.criterion}|${r.element}`);
            return (
              <li key={`${r.criterion}|${r.element}`} className="flist-row">
                <span className="flist-crit mono">{r.criterion}</span>
                <span className="flist-body">
                  {change && (
                    <span className="flist-state" data-state={change.state}>
                      {stateLabel(change)}
                    </span>
                  )}
                  <span className="flist-msg">{r.messages[0]}</span>
                  <code className="flist-el" title={r.html}>
                    {r.element}
                  </code>
                  <span className="flist-by mono">
                    {r.rules.join(", ")} · {r.engines.map((e) => ENGINE_NAMES[e]).join(", ")}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {identity && (
        <div className="flist-note">
          <span>Since turn {prev}</span>
          <p className="flist-muted">
            {Math.round((100 * identity.elements.identical) / Math.max(1, identity.elements.after))}% of the page is unchanged from turn {prev}; {identity.elements.after - identity.elements.matched}{" "}
            of {identity.elements.after} elements are new.
          </p>
          {gone.length > 0 && (
            <ul className="flist-gone">
              {gone.map((c) => (
                <li key={`${c.criterion}|${c.element}`}>
                  <span className="mono">{c.criterion}</span>{" "}
                  <span className="flist-state" data-state={c.state}>
                    {stateLabel(c)}
                  </span>{" "}
                  <code className="flist-el">{c.element}</code>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {audit.identity?.status === "error" && (
        <p className="flist-muted">
          Couldn't compare with turn {prev}: {audit.identity.error}
        </p>
      )}
      {(review > 0 || best > 0 || outside > 0 || notices > 0) && (
        <p className="flist-muted">
          Not counted:{" "}
          {[
            review && `${review} for manual review`,
            best && `${best} best practice, no success criterion`,
            outside && `${outside} outside WCAG 2.2 A/AA`,
            notices && `${notices} HTML_CodeSniffer notices`,
          ]
            .filter(Boolean)
            .join(" · ")}
          .
        </p>
      )}
      {external.length > 0 && (
        <div className="flist-note">
          <span>Blocked outside requests</span>
          <ul>
            {external.map((u) => (
              <li key={u} className="mono">
                {u}
              </li>
            ))}
          </ul>
        </div>
      )}
      {errors.length > 0 && (
        <div className="flist-note">
          <span>Script errors on the page</span>
          <ul>
            {errors.map((e) => (
              <li key={e} className="mono">
                {e}
              </li>
            ))}
          </ul>
        </div>
      )}
      <ul className="flist-engines">
        {ran.map((a) => (
          <li key={a.fingerprint} data-status={a.status}>
            {ENGINE_NAMES[a.engine]}
            {a.status === "ok" && (
              <span className="mono">
                {" "}
                {a.engineVersion}
                {a.viewport ? ` · ${a.viewport.width}px` : ""}
              </span>
            )}
            {a.status === "unavailable" && " · not in the harness yet"}
            {a.status === "error" && ` · couldn't audit this page: ${a.error}`}
          </li>
        ))}
      </ul>
    </div>
  );
}
