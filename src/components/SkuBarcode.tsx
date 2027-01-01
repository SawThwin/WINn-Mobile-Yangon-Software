import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

interface SkuBarcodeProps {
  value: string;
  height?: number;
  width?: number;
  fontSize?: number;
  displayValue?: boolean;
  className?: string;
}

export function SkuBarcode({
  value,
  height = 42,
  width = 1.6,
  fontSize = 11,
  displayValue = true,
  className = '',
}: SkuBarcodeProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const cleanValue = value.trim();

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !cleanValue) return;
    try {
      JsBarcode(svg, cleanValue, {
        format: 'CODE128',
        width,
        height,
        displayValue,
        fontSize,
        font: 'JetBrains Mono, ui-monospace, monospace',
        textMargin: 2,
        margin: 4,
        background: '#ffffff',
        lineColor: '#111827',
      });
    } catch {
      svg.replaceChildren();
    }
  }, [cleanValue, height, width, fontSize, displayValue]);

  if (!cleanValue) return null;

  return (
    <svg
      ref={svgRef}
      role="img"
      aria-label={`Barcode ${cleanValue}`}
      className={`max-w-full h-auto ${className}`}
    />
  );
}
