/**
 * Chart export utility for downloading charts as PNG or SVG images.
 * Implements Requirement 17.3: chart export functionality.
 */

import type { ChartExportOptions } from './types';

/**
 * Exports a chart container as PNG or SVG image.
 * @param containerEl - The DOM element wrapping the chart (contains the SVG)
 * @param options - Export options including format, filename, dimensions
 */
export async function exportChart(
  containerEl: HTMLElement | null,
  options: ChartExportOptions
): Promise<void> {
  if (!containerEl) {
    console.warn('Chart export: container element not found');
    return;
  }

  const svgEl = containerEl.querySelector('svg');
  if (!svgEl) {
    console.warn('Chart export: no SVG element found in container');
    return;
  }

  const {
    filename = 'chart',
    format,
    width = svgEl.clientWidth || 800,
    height = svgEl.clientHeight || 400,
    backgroundColor = 'transparent',
  } = options;

  // Clone the SVG to avoid mutating the original
  const clonedSvg = svgEl.cloneNode(true) as SVGSVGElement;
  clonedSvg.setAttribute('width', String(width));
  clonedSvg.setAttribute('height', String(height));
  clonedSvg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');

  // Add background if specified
  if (backgroundColor !== 'transparent') {
    const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bgRect.setAttribute('width', '100%');
    bgRect.setAttribute('height', '100%');
    bgRect.setAttribute('fill', backgroundColor);
    clonedSvg.insertBefore(bgRect, clonedSvg.firstChild);
  }

  // Inline computed styles for accurate export
  inlineStyles(svgEl, clonedSvg);

  const svgData = new XMLSerializer().serializeToString(clonedSvg);
  const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });

  if (format === 'svg') {
    downloadBlob(svgBlob, `${filename}.svg`);
    return;
  }

  // PNG export via canvas
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    console.warn('Chart export: could not get canvas context');
    return;
  }

  const img = new Image();
  const url = URL.createObjectURL(svgBlob);

  return new Promise<void>((resolve) => {
    img.onload = () => {
      if (backgroundColor !== 'transparent') {
        ctx.fillStyle = backgroundColor;
        ctx.fillRect(0, 0, width, height);
      }
      ctx.drawImage(img, 0, 0, width, height);
      URL.revokeObjectURL(url);

      canvas.toBlob((blob) => {
        if (blob) {
          downloadBlob(blob, `${filename}.png`);
        }
        resolve();
      }, 'image/png');
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      console.warn('Chart export: failed to render SVG to canvas');
      resolve();
    };

    img.src = url;
  });
}

/**
 * Inline critical styles from the original SVG to the cloned SVG for export.
 */
function inlineStyles(original: Element, clone: Element): void {
  const originalChildren = original.children;
  const cloneChildren = clone.children;

  if (original instanceof SVGElement && clone instanceof SVGElement) {
    const computedStyle = window.getComputedStyle(original);
    const importantProps = ['fill', 'stroke', 'stroke-width', 'font-family', 'font-size', 'opacity'];
    for (const prop of importantProps) {
      const value = computedStyle.getPropertyValue(prop);
      if (value) {
        (clone as SVGElement).style.setProperty(prop, value);
      }
    }
  }

  for (let i = 0; i < originalChildren.length && i < cloneChildren.length; i++) {
    inlineStyles(originalChildren[i], cloneChildren[i]);
  }
}

/**
 * Triggers a file download from a Blob.
 */
function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
