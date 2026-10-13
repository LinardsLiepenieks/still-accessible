import type { ReactNode } from "react";
import "./AppShell.css";

/** Sidebar on the left, the page on the right. */
export function AppShell({ sidebar, children }: { sidebar: ReactNode; children: ReactNode }) {
  return (
    <div className="shell">
      {sidebar}
      <main className="shell-main">{children}</main>
    </div>
  );
}
