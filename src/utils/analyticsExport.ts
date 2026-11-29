import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

export interface ExportKpiItem {
  label: string;
  value: string;
  change?: string;
}

export interface AnalyticsExportPayload {
  reportTitle: string;
  dateRangeLabel: string;
  generatedAt: string;
  kpiSummary: ExportKpiItem[];
  headers: string[];
  rows: Array<Array<string | number>>;
  fileName: string;
  chartContainerEl?: HTMLElement | null;
}

function escapeCsvCell(val: string | number | null | undefined): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportAnalyticsCsv(payload: AnalyticsExportPayload): void {
  const lines: string[] = [];
  lines.push(['AR Market BD — Analytics & Reports'].map(escapeCsvCell).join(','));
  lines.push(['Report Title', payload.reportTitle].map(escapeCsvCell).join(','));
  lines.push(['Selected Date Range (BST)', payload.dateRangeLabel].map(escapeCsvCell).join(','));
  lines.push(['Generated At', payload.generatedAt].map(escapeCsvCell).join(','));
  lines.push('');
  lines.push(['KPI Summary', 'Value', 'Comparison'].map(escapeCsvCell).join(','));
  payload.kpiSummary.forEach((k) => {
    lines.push([k.label, k.value, k.change || '—'].map(escapeCsvCell).join(','));
  });
  lines.push('');
  if (payload.headers.length > 0) {
    lines.push(payload.headers.map(escapeCsvCell).join(','));
    payload.rows.forEach((row) => {
      lines.push(row.map(escapeCsvCell).join(','));
    });
  }

  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = payload.fileName.endsWith('.csv') ? payload.fileName : `${payload.fileName}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const MODERN_COLOR_FN_RE = /(?:oklch|oklab|lch|lab|hwb|color-mix|color)\s*\(/i;

function resolveSingleColorExpr(
  expr: string,
  ctx: CanvasRenderingContext2D | null,
  cache: Map<string, string>
): string {
  const cached = cache.get(expr);
  if (cached) return cached;

  let resolved = 'rgb(100, 116, 139)';
  if (ctx) {
    try {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = '#010203';
      ctx.fillStyle = expr;
      const parsedStyle = ctx.fillStyle;
      if (parsedStyle && parsedStyle !== '#010203') {
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
        resolved =
          a === 255
            ? `rgb(${r}, ${g}, ${b})`
            : a === 0
            ? 'rgba(0, 0, 0, 0)'
            : `rgba(${r}, ${g}, ${b}, ${Number((a / 255).toFixed(3))})`;
      }
    } catch {
      resolved = 'rgb(100, 116, 139)';
    }
  } else {
    // Fallback for non-canvas test environments
    if (/transparent|\/\s*0(?:\.0+)?\s*\)/i.test(expr)) {
      resolved = 'rgba(0, 0, 0, 0)';
    } else if (/oklab|color-mix/i.test(expr)) {
      resolved = 'rgba(15, 23, 42, 0.08)';
    }
  }

  cache.set(expr, resolved);
  return resolved;
}

export function normalizeCssColorValue(
  value: string,
  ctx: CanvasRenderingContext2D | null = null,
  cache: Map<string, string> = new Map()
): string {
  if (!value || !MODERN_COLOR_FN_RE.test(value)) return value;

  let out = '';
  let i = 0;
  const len = value.length;
  while (i < len) {
    const rest = value.slice(i);
    const match = rest.match(/^(?:oklch|oklab|lch|lab|hwb|color-mix|color)\s*\(/i);
    if (match) {
      let depth = 0;
      let end = i + match[0].length - 1;
      for (; end < len; end++) {
        if (value[end] === '(') depth++;
        else if (value[end] === ')') {
          depth--;
          if (depth === 0) {
            end++;
            break;
          }
        }
      }
      const expr = value.slice(i, end);
      out += resolveSingleColorExpr(expr, ctx, cache);
      i = end;
    } else {
      out += value[i];
      i++;
    }
  }
  return out;
}

const COLOR_STYLE_PROPS: Array<[keyof CSSStyleDeclaration, string]> = [
  ['color', 'color'],
  ['backgroundColor', 'background-color'],
  ['backgroundImage', 'background-image'],
  ['borderTopColor', 'border-top-color'],
  ['borderRightColor', 'border-right-color'],
  ['borderBottomColor', 'border-bottom-color'],
  ['borderLeftColor', 'border-left-color'],
  ['outlineColor', 'outline-color'],
  ['textDecorationColor', 'text-decoration-color'],
  ['boxShadow', 'box-shadow'],
  ['textShadow', 'text-shadow'],
  ['caretColor', 'caret-color'],
  ['fill', 'fill'],
  ['stroke', 'stroke'],
  ['stopColor', 'stop-color'],
];

export function sanitizeClonedDocumentColors(clonedDoc: Document, clonedRoot: HTMLElement): void {
  const cache = new Map<string, string>();
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    const probeCanvas = clonedDoc.createElement('canvas');
    probeCanvas.width = 1;
    probeCanvas.height = 1;
    ctx = probeCanvas.getContext('2d');
  } catch {
    ctx = null;
  }

  // 1. Inline normalized computed colors FIRST while CSS variables in <style> are still intact
  const view = clonedDoc.defaultView || (typeof window !== 'undefined' ? window : null);
  const elements: Element[] = [];
  if (clonedDoc.documentElement) elements.push(clonedDoc.documentElement);
  if (clonedDoc.body) elements.push(clonedDoc.body);

  let ancestor: HTMLElement | null = clonedRoot.parentElement;
  while (ancestor && ancestor !== clonedDoc.body && ancestor !== clonedDoc.documentElement) {
    elements.push(ancestor);
    ancestor = ancestor.parentElement;
  }
  elements.push(clonedRoot);
  clonedRoot.querySelectorAll('*').forEach((node) => elements.push(node));

  elements.forEach((el) => {
    const htmlOrSvg = el as HTMLElement | SVGElement;
    if (!htmlOrSvg.style) return;

    if (view && typeof view.getComputedStyle === 'function') {
      const computed = view.getComputedStyle(el);
      COLOR_STYLE_PROPS.forEach(([camelProp, kebabProp]) => {
        const val = computed[camelProp];
        if (typeof val === 'string' && MODERN_COLOR_FN_RE.test(val)) {
          htmlOrSvg.style.setProperty(kebabProp, normalizeCssColorValue(val, ctx, cache), 'important');
        }
      });
      for (let i = 0; i < computed.length; i++) {
        const propName = computed[i];
        if (!propName || propName.startsWith('--')) continue;
        const propVal = computed.getPropertyValue(propName);
        if (propVal && MODERN_COLOR_FN_RE.test(propVal)) {
          htmlOrSvg.style.setProperty(propName, normalizeCssColorValue(propVal, ctx, cache), 'important');
        }
      }
    }

    // Also sanitize any inline style or SVG presentation attributes
    const inlineStyle = htmlOrSvg.getAttribute('style');
    if (inlineStyle && MODERN_COLOR_FN_RE.test(inlineStyle)) {
      htmlOrSvg.setAttribute('style', normalizeCssColorValue(inlineStyle, ctx, cache));
    }
    ['fill', 'stroke', 'stop-color', 'color'].forEach((attr) => {
      const attrVal = htmlOrSvg.getAttribute(attr);
      if (attrVal && MODERN_COLOR_FN_RE.test(attrVal)) {
        htmlOrSvg.setAttribute(attr, normalizeCssColorValue(attrVal, ctx, cache));
      }
    });
  });

  // 2. Rewrite any <style> blocks containing oklch/oklab/color-mix in the cloned doc
  const styleTags = clonedDoc.querySelectorAll('style');
  styleTags.forEach((styleEl) => {
    const css = styleEl.textContent;
    if (css && MODERN_COLOR_FN_RE.test(css)) {
      styleEl.textContent = normalizeCssColorValue(css, ctx, cache);
    }
  });

  // 3. Rewrite same-origin CSSRule custom properties / declarations if present
  try {
    Array.from(clonedDoc.styleSheets || []).forEach((sheet) => {
      try {
        const rules = sheet.cssRules;
        if (!rules) return;
        for (let r = 0; r < rules.length; r++) {
          const rule = rules[r] as CSSStyleRule;
          const style = rule?.style;
          if (!style) continue;
          for (let p = 0; p < style.length; p++) {
            const propName = style[p];
            const propVal = style.getPropertyValue(propName);
            if (propVal && MODERN_COLOR_FN_RE.test(propVal)) {
              style.setProperty(
                propName,
                normalizeCssColorValue(propVal, ctx, cache),
                style.getPropertyPriority(propName)
              );
            }
          }
        }
      } catch {
        // Ignore cross-origin stylesheets
      }
    });
  } catch {
    // Ignore stylesheet access errors
  }
}

export async function exportAnalyticsPdf(payload: AnalyticsExportPayload): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  let y = 14;

  // Branded Header Band (#008080 Teal)
  doc.setFillColor(0, 128, 128);
  doc.roundedRect(margin, y, 12, 12, 2.5, 2.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('AR', margin + 6, y + 7.5, { align: 'center' });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(14);
  doc.text('AR Market BD', margin + 15, y + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Bangladesh B2B & B2C Multi-Vendor Marketplace · Executive Analytics Report', margin + 15, y + 10.5);

  y += 16;
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  // Report Metadata
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(payload.reportTitle, margin, y);
  y += 5.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Date Range: ${payload.dateRangeLabel}   |   Generated: ${payload.generatedAt}`, margin, y);
  y += 7;

  // KPI Summary Grid (2 columns per row)
  if (payload.kpiSummary.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(0, 128, 128);
    doc.text('KPI Summary', margin, y);
    y += 4;

    const colW = (pageWidth - margin * 2 - 4) / 2;
    for (let i = 0; i < payload.kpiSummary.length; i += 2) {
      if (y + 16 > pageHeight - 16) {
        doc.addPage();
        y = 14;
      }
      const pair = [payload.kpiSummary[i], payload.kpiSummary[i + 1]];
      pair.forEach((item, colIdx) => {
        if (!item) return;
        const x = margin + colIdx * (colW + 4);
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(x, y, colW, 13, 1.5, 1.5, 'FD');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        doc.text(item.label.slice(0, 38), x + 3, y + 4.8);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(15, 23, 42);
        doc.text(String(item.value).slice(0, 28), x + 3, y + 10.2);
        if (item.change) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.5);
          doc.setTextColor(0, 128, 128);
          doc.text(String(item.change).slice(0, 20), x + colW - 3, y + 10.2, { align: 'right' });
        }
      });
      y += 15;
    }
    y += 2;
  }

  // Optional Chart Visual Capture
  if (payload.chartContainerEl) {
    try {
      const canvas = await html2canvas(payload.chartContainerEl, {
        scale: 1.5,
        backgroundColor: '#FFFFFF',
        useCORS: true,
        logging: false,
        onclone: (clonedDoc, clonedEl) => {
          sanitizeClonedDocumentColors(clonedDoc, clonedEl);
        },
      });
      const imgData = canvas.toDataURL('image/png');
      const imgW = pageWidth - margin * 2;
      const imgH = Math.min(85, (canvas.height * imgW) / Math.max(1, canvas.width));
      if (y + imgH + 10 > pageHeight - 14) {
        doc.addPage();
        y = 14;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(0, 128, 128);
      doc.text('Charts & Visual Trends', margin, y);
      y += 3.5;
      doc.addImage(imgData, 'PNG', margin, y, imgW, imgH);
      y += imgH + 6;
    } catch (err) {
      console.warn('Chart capture skipped during PDF generation:', err);
    }
  }

  // Detailed Data Table
  if (payload.headers.length > 0 && payload.rows.length > 0) {
    if (y + 20 > pageHeight - 14) {
      doc.addPage();
      y = 14;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(0, 128, 128);
    doc.text('Detailed Data Table', margin, y);
    y += 4.5;

    const usableW = pageWidth - margin * 2;
    const colCount = payload.headers.length;
    const colW = usableW / Math.max(1, colCount);

    const drawHeader = () => {
      doc.setFillColor(0, 128, 128);
      doc.rect(margin, y, usableW, 7, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      payload.headers.forEach((h, idx) => {
        doc.text(String(h).slice(0, 18), margin + idx * colW + 1.5, y + 4.7);
      });
      y += 7;
    };

    drawHeader();

    const maxRows = payload.rows.slice(0, 250);
    maxRows.forEach((row, rIdx) => {
      if (y + 6.5 > pageHeight - 12) {
        doc.addPage();
        y = 14;
        drawHeader();
      }
      if (rIdx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, usableW, 6.2, 'F');
      }
      doc.setTextColor(30, 41, 59);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      row.forEach((cell, cIdx) => {
        doc.text(String(cell ?? '—').slice(0, 20), margin + cIdx * colW + 1.5, y + 4.2);
      });
      y += 6.2;
    });
  }

  const outName = payload.fileName.endsWith('.pdf') ? payload.fileName : `${payload.fileName}.pdf`;
  doc.save(outName);
}
