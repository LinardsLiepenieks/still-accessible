import type { TurnRecord } from "../../../../src/shared/types.ts";
import { PageFrame } from "../PageFrame/PageFrame.tsx";
import { ResponseParts } from "../ResponseParts/ResponseParts.tsx";
import "./TurnColumn.css";

interface Props {
  turn: TurnRecord;
  pageHref: (file: string) => string;
  /** The band's colour: the turn's drift once audited, neutral until then. */
  background?: string;
  /** Right side of the band, e.g. "4 violations"; until the audit, the reply's size. */
  note?: string;
}

/** One turn of the pair: its band, the page (a desktop width scaled to the column), then the prompt and the reply. */
export function TurnColumn({ turn, pageHref, background = "var(--neutral)", note }: Props) {
  const id = `tcol-${turn.turn}`;
  const u = turn.usage;
  return (
    <section className="tcol" aria-labelledby={id}>
      <div className="tcol-band" style={{ background }}>
        <h2 id={id}>
          <b>T{turn.turn}</b>
        </h2>
        <span className="tcol-note mono">{note ?? (turn.file ? "not audited yet" : "no page")}</span>
      </div>
      {turn.file ? (
        <PageFrame src={pageHref(turn.file)} title={`Turn ${turn.turn} page`} height={537} pageWidth={1280} />
      ) : (
        <p className="tcol-nopage">No page in this reply, so the run stopped here.</p>
      )}
      <div className="tcol-prompt">
        <h3>Turn {turn.turn} prompt</h3>
        <p>{turn.prompt}</p>
      </div>
      <div className="tcol-reply">
        <h3>
          Reply <span className="tcol-meta mono">· {(turn.ms / 1000).toFixed(1)} s · {u.inputTokens.toLocaleString()} in / {u.outputTokens.toLocaleString()} out{turn.attempts > 1 ? ` · ${turn.attempts} attempts` : ""}</span>
        </h3>
        <ResponseParts parts={turn.response.parts} pageHref={pageHref} />
      </div>
    </section>
  );
}
