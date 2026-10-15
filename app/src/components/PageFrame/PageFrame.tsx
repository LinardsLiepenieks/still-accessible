import { useEffect, useRef, useState } from "react";
import "./PageFrame.css";

interface Props {
  src: string;
  title: string;
  /** Height of the frame on screen. */
  height?: number;
  /** Lay the page out at this width (a desktop viewport) and scale it down to fit the column. */
  pageWidth?: number;
  /** Show the "Open on its own" link under the frame. */
  openLink?: boolean;
}

/**
 * A generated page in a sandboxed frame. The server also sends a CSP sandbox,
 * so the page runs in an origin of its own either way; this attribute keeps
 * it boxed even if the header were lost.
 */
export function PageFrame({ src, title, height = 720, pageWidth, openLink = true }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    if (!pageWidth || !box.current) return;
    const el = box.current;
    // A column with no width yet (mid-layout) keeps the last scale rather than dividing by zero.
    const ro = new ResizeObserver(() => el.clientWidth > 0 && setScale(Math.min(1, el.clientWidth / pageWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [pageWidth]);

  const frame = (
    <iframe
      className="pframe-frame"
      src={src}
      title={title}
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      loading="lazy"
      style={pageWidth ? { width: pageWidth, height: height / scale, transform: `scale(${scale})` } : { height }}
    />
  );
  return (
    <div className="pframe">
      {pageWidth ? (
        <div ref={box} className="pframe-box" style={{ height }}>
          {frame}
        </div>
      ) : (
        frame
      )}
      {openLink && (
        <a className="pframe-open mono" href={src} target="_blank" rel="noreferrer">
          Open on its own
        </a>
      )}
    </div>
  );
}
