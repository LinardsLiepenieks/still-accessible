import { Fragment, type ReactNode } from "react";
import "./FormSection.css";

interface Props {
  id: string;
  title: ReactNode;
  /** Grey extras after the title, separated by dots: "MODELS · 2 of 3 · Select all". */
  extras?: ReactNode[];
  children: ReactNode;
}

/** A form section: a ruled top edge, an uppercase title row, then its content. */
export function FormSection({ id, title, extras = [], children }: Props) {
  return (
    <section className="fsec" aria-labelledby={id}>
      <div className="fsec-head">
        <h2 id={id}>{title}</h2>
        {extras.map((x, i) => (
          <Fragment key={i}>
            <span className="fsec-dot" aria-hidden="true">·</span>
            {x}
          </Fragment>
        ))}
      </div>
      {children}
    </section>
  );
}
