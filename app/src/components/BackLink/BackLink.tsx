import type { ReactNode } from "react";
import { Link } from "react-router";
import "./BackLink.css";

/** "← Experiments": the way back up, above a page's title. */
export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link className="backlink" to={to}>
      <span aria-hidden="true">← </span>
      {children}
    </Link>
  );
}
