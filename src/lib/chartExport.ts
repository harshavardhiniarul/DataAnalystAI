/**
 * Pure SVG-to-PNG chart exporter for Recharts containers.
 * Avoids Tailwind v4 oklch parsing errors common in DOM screenshot libraries.
 */
export async function exportChartSvgToPngDataUrl(
  containerEl: HTMLElement | null,
  options?: { title?: string; isDark?: boolean; scale?: number }
): Promise<string | null> {
  if (!containerEl) return null;
  const svg = containerEl.querySelector("svg.recharts-surface") as SVGSVGElement | null;
  if (!svg) return null;

  const isDark = options?.isDark ?? true;
  const scale = options?.scale ?? 2;
  const rect = svg.getBoundingClientRect();
  const width = Math.max(320, Math.round(rect.width || 680));
  const height = Math.max(220, Math.round(rect.height || 360));
  const headerH = options?.title ? 44 : 16;

  const cloned = svg.cloneNode(true) as SVGSVGElement;
  cloned.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  cloned.setAttribute("width", String(width));
  cloned.setAttribute("height", String(height));
  cloned.setAttribute("viewBox", svg.getAttribute("viewBox") || `0 0 ${width} ${height}`);

  // Inline basic font styles for consistent rasterization
  const styleEl = document.createElementNS("http://www.w3.org/2000/svg", "style");
  styleEl.textContent = `
    text { font-family: "DM Sans", system-ui, -apple-system, sans-serif; }
  `;
  cloned.insertBefore(styleEl, cloned.firstChild);

  const svgData = new XMLSerializer().serializeToString(cloned);
  const svgBlob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("Failed to render SVG chart image."));
      i.src = url;
    });

    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = (height + headerH) * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.scale(scale, scale);
    ctx.fillStyle = isDark ? "#0E172A" : "#FFFFFF";
    ctx.fillRect(0, 0, width, height + headerH);

    if (options?.title) {
      ctx.fillStyle = isDark ? "#E6EDF7" : "#0F172A";
      ctx.font = '600 15px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(options.title, 20, 28);
    }

    ctx.drawImage(img, 0, headerH, width, height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function downloadChartAsPng(
  containerEl: HTMLElement | null,
  fileName: string,
  options?: { title?: string; isDark?: boolean }
): Promise<boolean> {
  const dataUrl = await exportChartSvgToPngDataUrl(containerEl, options);
  if (!dataUrl) return false;
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = fileName.endsWith(".png") ? fileName : `${fileName}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return true;
}
