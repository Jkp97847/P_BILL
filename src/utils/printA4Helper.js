/**
 * Smart A4 Auto-Fit Print Helper
 * Ensures bills adjust cleanly onto a single A4 page when content doesn't genuinely require a second page,
 * preventing awkward trailing overflow of signatures, QR boxes, or 1-2 lines onto Page 2.
 */

let afterPrintListenerAttached = false;
let lastAdjustedElements = [];

function clearAdjustedZoom() {
  lastAdjustedElements.forEach((el) => {
    if (el && el.style) {
      el.style.zoom = '';
    }
  });
  lastAdjustedElements = [];
}

/**
 * Measures each bill element inside the given print container at A4 printable width (~196mm)
 * and applies proportional CSS zoom (between 0.72 and 0.99) if a single-page-sized bill
 * slightly overflows 1 A4 page height. Bills with genuinely multi-page content (< 0.72 ratio)
 * retain zoom = 1 so they paginate cleanly with repeating table headers.
 */
export function applyA4AutoFit(
  containerSelector = '#print-container',
  itemSelector = '#printable-bill, #printable-purchase-container, .recharge-slip-wrapper'
) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  clearAdjustedZoom();

  const container = document.querySelector(containerSelector);
  if (!container) return;

  // Save inline styles to restore cleanly after measurement
  const prevDisplay = container.style.display;
  const prevPosition = container.style.position;
  const prevLeft = container.style.left;
  const prevTop = container.style.top;
  const prevWidth = container.style.width;
  const prevVisibility = container.style.visibility;
  const prevPointerEvents = container.style.pointerEvents;
  const prevZIndex = container.style.zIndex;

  try {
    // Temporarily render off-screen at exact A4 portrait printable width (210mm - 12mm horizontal margins = 198mm)
    container.style.display = 'block';
    container.style.position = 'fixed';
    container.style.left = '-99999px';
    container.style.top = '0';
    container.style.width = '196mm';
    container.style.visibility = 'hidden';
    container.style.pointerEvents = 'none';
    container.style.zIndex = '-1';

    const items = Array.from(container.querySelectorAll(itemSelector));
    if (items.length === 0) return;

    // A4 portrait ratio: 297mm / 210mm = 1.414. Printable area with 5mm top/bottom margins (287mm / 196mm = 1.464).
    // Use 1.38 of measured container width as a safe single-page height budget so footer/borders never clip to Page 2.
    const measuredWidth = container.getBoundingClientRect().width || 740;
    const safeOnePageHeight = Math.floor(measuredWidth * 1.38);

    items.forEach((el) => {
      el.style.zoom = '';
      const contentHeight = el.scrollHeight || el.getBoundingClientRect().height || 0;

      if (contentHeight > safeOnePageHeight && contentHeight > 0) {
        const neededRatio = safeOnePageHeight / contentHeight;

        // If the bill does NOT genuinely need a second page (overflow is <= ~38%, i.e., ratio >= 0.72),
        // adjust/scale it smoothly into 1 A4 page.
        if (neededRatio >= 0.72) {
          const clampedScale = Math.max(0.72, Math.min(0.99, Math.floor(neededRatio * 100) / 100));
          el.style.zoom = String(clampedScale);
          lastAdjustedElements.push(el);
        }
      }
    });
  } catch (err) {
    console.warn('A4 Auto-Fit calculation warning:', err);
  } finally {
    // Restore container styles immediately
    container.style.display = prevDisplay;
    container.style.position = prevPosition;
    container.style.left = prevLeft;
    container.style.top = prevTop;
    container.style.width = prevWidth;
    container.style.visibility = prevVisibility;
    container.style.pointerEvents = prevPointerEvents;
    container.style.zIndex = prevZIndex;
  }

  if (!afterPrintListenerAttached) {
    afterPrintListenerAttached = true;
    window.addEventListener('afterprint', clearAdjustedZoom);
    window.addEventListener('beforeprint', () => {
      // Re-run A4 fit when user triggers Ctrl+P directly from browser menu
      applyA4AutoFit('#print-container', '#printable-bill, #printable-purchase-container');
      applyA4AutoFit('#recharge-print-container', '.recharge-slip-wrapper');
    });
  }
}

/**
 * Applies A4 auto-fit and opens browser print dialog cleanly.
 */
export function triggerA4Print(
  containerSelector = '#print-container',
  itemSelector = '#printable-bill, #printable-purchase-container, .recharge-slip-wrapper',
  delayMs = 200
) {
  setTimeout(() => {
    applyA4AutoFit(containerSelector, itemSelector);
    window.print();
  }, delayMs);
}
