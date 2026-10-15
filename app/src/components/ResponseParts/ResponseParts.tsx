import type { ResponsePart } from "../../../../src/shared/types.ts";
import "./ResponseParts.css";

/** A model's reply, part by part, in the order it came: thinking, prose, and the page (as a link to its file). */
export function ResponseParts({ parts, pageHref }: { parts: ResponsePart[]; pageHref?: (file: string) => string }) {
  if (parts.length === 0) return <p className="rparts-empty">Empty reply.</p>;
  return (
    <ol className="rparts">
      {parts.map((p, i) => (
        <li key={i} className="rparts-item" data-kind={p.kind}>
          <span className="cap rparts-kind">{p.kind === "code" ? "Page" : p.kind === "thinking" ? "Thinking" : "Text"}</span>
          {p.kind === "thinking" &&
            (p.text === null ? (
              <span className="rparts-muted">Hidden by the provider.</span>
            ) : (
              <details>
                <summary>{p.text.length.toLocaleString()} characters</summary>
                <p className="rparts-text">{p.text}</p>
              </details>
            ))}
          {p.kind === "text" && <p className="rparts-text">{p.text}</p>}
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
