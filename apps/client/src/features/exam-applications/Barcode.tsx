import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

/** A Code 128 barcode of a student's register number, drawn as an SVG so it prints sharply. */
export function Barcode({ value, showText = true }: Readonly<{ value: string; /** Print the value under the bars (default); false leaves only the bars. */ showText?: boolean }>) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!ref.current || value === '') return;
    try {
      JsBarcode(ref.current, value, { format: 'CODE128', displayValue: showText, height: 28, width: 1.5, fontSize: 10, margin: 0, background: '#ffffff', lineColor: '#000000' });
    } catch {
      // A value Code 128 cannot hold leaves the box empty rather than breaking the form.
    }
  }, [value, showText]);
  return <svg ref={ref} role="img" aria-label={`Barcode of ${value}`} />;
}
