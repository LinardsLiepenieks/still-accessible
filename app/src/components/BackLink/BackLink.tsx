import type { ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import "./BackLink.css";

/**
 * "← Experiments": the way back up, above a page's title. With `back`, it
 * returns to the page you came from, as it was; opened directly, it goes to `to`.
 */
export function BackLink({ to, back, children }: { to: string; back?: boolean; children: ReactNode }) {
  const navigate = useNavigate();
  const cameFromApp = useLocation().key !== "default";
  return (
    <Link
      className="backlink"
      to={to}
      onClick={(e) => {
        if (!back || !cameFromApp || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        navigate(-1);
      }}
    >
      <span aria-hidden="true">← </span>
      {children}
    </Link>
  );
}
