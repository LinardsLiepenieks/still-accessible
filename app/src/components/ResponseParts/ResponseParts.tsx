import type { ResponsePart } from "../../../../src/shared/types.ts";
import "./ResponseParts.css";

/** An agent's turn, part by part, in the order it came: thinking, prose, the tools it used, and the page it left (as a link to its file). */
export function ResponseParts({ parts, pageHref }: { parts: ResponsePart[]; pageHref?: (file: string) => string }) {
  if (parts.length === 0) return <p className="rparts-empty">Empty reply.</p>;
  return (
    <ol className="rparts">
      {parts.map((p, i) => (
        <li key={i} className="rparts-item" data-kind={p.kind}>
          <span className="cap rparts-kind">{p.kind === "code" ? "Page" : p.kind === "thinking" ? "Thinking" : p.kind === "tool" ? "Tool" : "Text"}</span>
          {p.kind === "thinking" &&
            (p.text === null ? (
              <span className="rparts-muted">Hidden by the agent.</span>
            ) : (
              <details>
                <summary>{p.text.length.toLocaleString()} characters</summary>
                <p className="rparts-text">{p.text}</p>
              </details>
            ))}
          {p.kind === "text" && <p className="rparts-text">{p.text}</p>}
          {p.kind === "tool" && (
            <span className="mono rparts-code">
              {p.name}
              {p.summary && <span className="rparts-muted"> · {p.summary}</span>}
            </span>
          )}
          {p.kind === "code" && (
            <span className="mono rparts-code">
              {pageHref ? (
                <a href={pageHref(p.file)} target="_blank" rel="noreferrer">
                  {p.file}
                </a>
              ) : (
                p.file
              )}{" "}
              · {p.language} · {p.chars.toLocaleString()} characters
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}
