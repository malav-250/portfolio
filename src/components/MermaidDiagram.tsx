"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

// Mermaid renders with `useMaxWidth: true`, which makes the SVG shrink to
// whatever the container is. For a wide diagram in a max-w-3xl article that
// meant ~36% of natural size on desktop and ~15% on a phone -- structurally
// correct and completely unreadable.
//
// Instead of shrinking without limit, stop at a readability floor and let the
// container scroll. Below roughly 70% of natural size Mermaid's labels stop
// being comfortably legible, so that is where shrinking stops.
const MIN_READABLE_SCALE = 0.7;

// Mermaid is dynamically imported because it's heavy (~500KB).
// Loading it client-side only on case-study pages keeps the home page bundle clean.

interface Props {
  code: string;
  caption?: string;
}

export default function MermaidDiagram({ code, caption }: Props) {
  const reactId = useId();
  const safeId = `mermaid-${reactId.replace(/:/g, "-")}`;
  const [svg, setSvg] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const [scrollable, setScrollable] = useState(false);

  // Size the SVG to the larger of (what fits) and (its readability floor),
  // never above its natural size. Small diagrams therefore still fit with no
  // scrollbar; only genuinely oversized ones overflow, and only into their
  // own container.
  const fit = useCallback(() => {
    const scroller = scrollRef.current;
    const host = hostRef.current;
    const el = host?.querySelector("svg");
    if (!scroller || !el) return;

    const viewBox = el.getAttribute("viewBox");
    const natural = viewBox
      ? parseFloat(viewBox.split(/[\s,]+/)[2])
      : el.getBoundingClientRect().width;
    if (!natural || Number.isNaN(natural)) return;

    const cs = getComputedStyle(scroller);
    const available =
      scroller.clientWidth -
      parseFloat(cs.paddingLeft || "0") -
      parseFloat(cs.paddingRight || "0");

    const width = Math.min(
      natural,
      Math.max(available, natural * MIN_READABLE_SCALE),
    );

    // Override Mermaid's inline `max-width` so the floor can win.
    el.style.maxWidth = "none";
    el.style.width = `${width}px`;
    el.style.height = "auto";

    setScrollable(scroller.scrollWidth > scroller.clientWidth + 1);
  }, []);

  useLayoutEffect(() => {
    if (!svg) return;
    fit();

    // Re-assert the sizing on the paths that can undo it:
    //  - a frame later, once the browser has done its first real layout;
    //  - when webfonts land, since label metrics shift;
    //  - if the host subtree is replaced (Mermaid re-render / fast refresh),
    //    because a fresh SVG arrives carrying Mermaid's own inline max-width;
    //  - on container resize.
    const raf = requestAnimationFrame(fit);

    let cancelled = false;
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    fonts?.ready.then(() => {
      if (!cancelled) fit();
    });

    const mo = new MutationObserver(fit);
    if (hostRef.current) {
      mo.observe(hostRef.current, { childList: true, subtree: false });
    }

    const ro = new ResizeObserver(fit);
    if (scrollRef.current) ro.observe(scrollRef.current);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      mo.disconnect();
      ro.disconnect();
    };
  }, [svg, fit]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const mermaid = (await import("mermaid")).default;

        // Theme tuned to the portfolio's dark accent palette.
        mermaid.initialize({
          startOnLoad: false,
          theme: "base",
          securityLevel: "loose",
          fontFamily:
            'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Inter, sans-serif',
          themeVariables: {
            background: "#0a0a0a",
            primaryColor: "#0e1014",
            primaryTextColor: "#e6e6e6",
            primaryBorderColor: "#1f2937",
            lineColor: "#4b5563",
            secondaryColor: "#0f172a",
            tertiaryColor: "#06182040",
            edgeLabelBackground: "#0a0a0a",
            clusterBkg: "#0e1014",
            clusterBorder: "#06b6d433",
            mainBkg: "#111827",
            nodeBorder: "#06b6d4",
            // Accent strokes & arrowheads
            defaultLinkColor: "#06b6d4",
            titleColor: "#e6e6e6",
          },
          flowchart: {
            curve: "basis",
            padding: 20,
            useMaxWidth: true,
            htmlLabels: true,
          },
        });

        const { svg: rendered } = await mermaid.render(safeId, code);
        if (!cancelled) setSvg(rendered);
      } catch (err) {
        console.error("[MermaidDiagram] render failed:", err);
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Render failed");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [code, safeId]);

  return (
    <figure className="my-10">
      <div
        ref={scrollRef}
        // tabIndex makes the overflow box reachable by keyboard, so arrow
        // keys scroll a wide diagram. Touch, mouse and trackpad already work
        // through native overflow scrolling.
        tabIndex={0}
        role="group"
        aria-label={caption ? `Diagram: ${caption}` : "Diagram"}
        className="rounded-2xl border border-border bg-surface-light/30 backdrop-blur-sm p-6 sm:p-10 overflow-x-auto focus:outline-none focus-visible:ring-1 focus-visible:ring-accent/50"
      >
        {error ? (
          <div className="text-sm text-amber-400/80">
            Diagram failed to render: {error}
          </div>
        ) : svg ? (
          <div
            ref={hostRef}
            className="mermaid-rendered [&_svg]:block [&_svg]:mx-auto [&_svg]:h-auto"
            // The SVG is generated server-side by mermaid; the input is our own
            // Mermaid code from portfolio.ts (no user input).
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        ) : (
          <div className="flex items-center gap-3 text-sm text-text-muted">
            <div className="w-4 h-4 rounded-full border-2 border-accent/30 border-t-accent animate-spin" />
            Loading diagram&hellip;
          </div>
        )}
      </div>
      {scrollable && (
        <div className="text-center text-[11px] text-text-muted mt-2 tracking-wide">
          Scroll the diagram horizontally to see the full width &rarr;
        </div>
      )}
      {caption && (
        <figcaption className="text-center text-sm text-text-muted mt-4 max-w-3xl mx-auto leading-relaxed">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
