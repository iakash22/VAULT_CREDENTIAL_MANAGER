import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";

/** Only Chromium can use an SVG filter as a backdrop. Others get the plain frosted pane. */
const CAN_REFRACT = typeof window !== "undefined" && "chrome" in window;

interface LiquidGlassProps {
  radius: number;
  /** How far the edge bends what is behind it, in pixels. */
  bend?: number;
  blur?: number;
  tint?: string;
}

/**
 * The glass itself, rendered behind its siblings inside an isolated, positioned parent.
 * A displacement map sized to the pane leaves the middle clear and bends the rim.
 */
export function LiquidGlass({ radius, bend = 90, blur = 5, tint = "rgb(var(--glass) / 0.5)" }: LiquidGlassProps) {
  const id = `lens-${useId().replace(/:/g, "")}`;
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || !CAN_REFRACT) {
      return undefined;
    }
    const observer = new ResizeObserver(() => {
      const next = { width: node.offsetWidth, height: node.offsetHeight };
      setBox((current) => (current.width === next.width && current.height === next.height ? current : next));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const refract = CAN_REFRACT && box.width > 0;
  const style: CSSProperties = { borderRadius: radius, zIndex: -1 };
  if (refract) {
    style.backdropFilter = `url(#${id}) blur(${blur}px) saturate(1.6)`;
    style.background = `linear-gradient(165deg, rgb(var(--shine) / 0.1), rgb(var(--shine) / 0.02) 40%, rgb(var(--shine) / 0.05)), ${tint}`;
  }

  return (
    <>
      <div ref={ref} aria-hidden="true" className="glass !absolute inset-0" style={style} />
      {refract ? (
        <svg aria-hidden="true" className="pointer-events-none absolute h-0 w-0">
          <filter id={id} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
            <feImage href={lensMap(box.width, box.height, radius)} x="0" y="0" width={box.width} height={box.height} result="map" preserveAspectRatio="none" />
            <feDisplacementMap in="SourceGraphic" in2="map" scale={-bend} xChannelSelector="R" yChannelSelector="B" />
          </filter>
        </svg>
      ) : null}
    </>
  );
}

function lensMap(width: number, height: number, radius: number): string {
  const edge = Math.min(width, height) * 0.07;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><defs><linearGradient id="x"><stop stop-color="#000"/><stop offset="1" stop-color="#f00"/></linearGradient><linearGradient id="y" x2="0" y2="1"><stop stop-color="#000"/><stop offset="1" stop-color="#00f"/></linearGradient></defs><rect width="${width}" height="${height}"/><rect width="${width}" height="${height}" fill="url(#x)"/><rect width="${width}" height="${height}" fill="url(#y)" style="mix-blend-mode:screen"/><rect x="${edge}" y="${edge}" width="${width - edge * 2}" height="${height - edge * 2}" rx="${radius}" fill="#800080" style="filter:blur(${Math.max(6, edge)}px)"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
