import type { ReactNode } from "react";
import type { TurnRecord } from "../../../../src/shared/types.ts";
import { PageFrame } from "../PageFrame/PageFrame.tsx";
import { ResponseParts } from "../ResponseParts/ResponseParts.tsx";
import "./TurnColumn.css";

interface Props {
  turn: TurnRecord;
  pageHref: (file: string) => string;
  /** The band's colour: the turn's drift once audited, neutral until then. */
  background?: string;
  /** Text colour on the band; the darkest drift colours take white. */
  foreground?: string;
  /** Right side of the band, e.g. "4 violations". */
  note?: string;
  /** The page's audit findings, shown under the page. */
  findings?: ReactNode;
  /** The page's full height at 1280px, when the audit has measured it; marks need it. */
  pageHeight?: number;
  /** Drawn over the page (the violation marks), given the page-to-screen scale. */
  overlay?: (scale: number) => ReactNode;
  /** Under the page: what the marks mean. */
  marksKey?: ReactNode;
}

/** One turn of the pair: its band, the page (a desktop width scaled to the column), its violations, then the prompt and the reply. */
export function TurnColumn({ turn, pageHref, background = "var(--neutral)", foreground, note, findings, pageHeight, overlay, marksKey }: Props) {
  const id = `tcol-${turn.turn}`;
  const u = turn.usage;
  return (
    <section className="tcol" aria-labelledby={id}>
      <div className="tcol-band" style={{ background, color: foreground }}>
        <h2 id={id}>
          <b>T{turn.turn}</b>
        </h2>
        <span className="tcol-note mono" style={foreground ? { color: foreground } : undefined}>
          {note ?? (turn.file ? "not audited yet" : "no page")}
        </span>
      </div>
      {turn.file ? (
        <PageFrame src={pageHref(turn.file)} title={`Turn ${turn.turn} page`} height={537} pageWidth={1280} pageHeight={pageHeight} overlay={overlay} footer={marksKey} />
      ) : (
        <p className="tcol-nopage">No page in this reply, so the run stopped here.</p>
      )}
      {turn.file && findings && (
        <div className="tcol-findings">
          <h3>Turn {turn.turn} violations</h3>
          {findings}
        </div>
      )}
      <div className="tcol-prompt">
        <h3>Turn {turn.turn} prompt</h3>
        <p>{turn.prompt}</p>
      </div>
      <div className="tcol-reply">
        <h3>
          Reply{" "}
          <span className="tcol-meta mono">
            · {(turn.ms / 1000).toFixed(1)} s · {u.inputTokens.toLocaleString()} in / {u.outputTokens.toLocaleString()} out{turn.attempts > 1 ? ` · ${turn.attempts} attempts` : ""}
          </span>
        </h3>
        <ResponseParts parts={turn.response.parts} pageHref={pageHref} />
      </div>
    </section>
  );
}
