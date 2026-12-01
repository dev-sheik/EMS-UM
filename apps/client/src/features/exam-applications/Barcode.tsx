import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

interface Props {
  value: string;
  /** Print the value under the bars (default); false leaves only the bars. */
  showText?: boolean;
  /** Height of the bars in pixels (default 28). */
  height?: number;
  /** Width of the narrowest bar in pixels (default 1.5). */
  barWidth?: number;
  /** Code 128 (default) or Code 39, which the university's application forms and scanners use. */
  format?: 'CODE128' | 'CODE39';
  /**
   * Print size: the narrow bar's width and the bars' height in millimetres. The barcode is then drawn at exactly
   * this size, shrunk only if it would be wider than maxWidthMm, so the printed bars match what scanners expect.
   */
  print?: { moduleMm: number; heightMm: number; maxWidthMm: number };
  className?: string;
}

/** A barcode of a student's register number, drawn as an SVG so it prints sharply. */
export function Barcode({ value, showText = true, height = 28, barWidth = 1.5, format = 'CODE128', print, className }: Readonly<Props>) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const svg = ref.current;
    if (!svg || value === '') return;
    try {
      JsBarcode(svg, value, {
        format,
        displayValue: showText,
        height: print ? 10 : height,
        width: print ? 1 : barWidth,
        fontSize: 10,
        margin: 0,
        background: '#ffffff',
        lineColor: '#000000',
      });
      if (print) {
        // One unit of the drawing is one narrow bar, so its width in units is the number of narrow bars.
        const modules = Number(svg.getAttribute('viewBox')?.split(' ')[2] ?? 0);
        const module = Math.min(print.moduleMm, print.maxWidthMm / modules);
        svg.setAttribute('preserveAspectRatio', 'none');
        svg.setAttribute('shape-rendering', 'crispEdges');
        svg.style.width = `${modules * module}mm`;
        svg.style.height = `${print.heightMm}mm`;
      }
    } catch {
      // A value the format cannot hold leaves the box empty rather than breaking the form.
      svg.replaceChildren();
    }
  }, [value, showText, height, barWidth, format, print]);
  return <svg ref={ref} role="img" aria-label={`Barcode of ${value}`} className={className} />;
}
