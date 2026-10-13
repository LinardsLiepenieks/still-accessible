import type { ReactNode } from "react";
import { Link } from "react-router";
import "./Button.css";

type Variant = "outline" | "solid" | "text";

interface Props {
  variant?: Variant;
  icon?: "plus";
  /** Marks the page this button leads to as the current one. */
  current?: boolean;
  /** A link instead of a button. */
  to?: string;
  type?: "button" | "submit";
  disabled?: boolean;
  wide?: boolean;
  onClick?: () => void;
  children: ReactNode;
}

const Plus = () => (
  <svg width="12" height="12" viewBox="0 0 14 14" aria-hidden="true">
    <path d="M7 1v12M1 7h12" stroke="currentColor" strokeWidth="1.75" fill="none" />
  </svg>
);

export function Button({ variant = "outline", icon, current, to, type = "button", disabled, wide, onClick, children }: Props) {
  const cls = `btn btn-${variant}${wide ? " btn-wide" : ""}`;
  const body = (
    <>
      {icon === "plus" && <Plus />}
      {children}
    </>
  );
  if (to)
    return (
      <Link className={cls} to={to} aria-current={current ? "page" : undefined}>
        {body}
      </Link>
    );
  return (
    <button className={cls} type={type} disabled={disabled} onClick={onClick}>
      {body}
    </button>
  );
}
