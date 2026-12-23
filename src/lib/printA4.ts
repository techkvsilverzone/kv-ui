/**
 * Bills print and save as ONE A4 page whatever the screen: on a phone the bill was laid out at
 * the phone's width (narrow, tall) and spilled onto a second page. Both paths lay the bill out at
 * the A4 content width first, then shrink it to fit one page; only a bill too long to shrink
 * legibly (a long passbook ledger) flows onto more pages.
 */
export const A4_CONTENT_PX = 718; // 190 mm (A4 minus 10 mm margins) at 96 dpi
export const A4_CONTENT_HEIGHT_PX = 1047; // 277 mm
/** Below this the text gets too small to read; longer bills take more pages instead. */
export const MIN_FIT_SCALE = 0.55;

export const PRINT_PAGE_STYLE = `
  @page { size: A4 portrait; margin: 10mm; }
  html, body { margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
`;

/** One-page scale for a bill `height` px tall at A4 width: 1 when it fits, null when it can't shrink enough. */
export function fitScale(height: number, pageHeight = A4_CONTENT_HEIGHT_PX): number | null {
  if (height <= pageHeight) return 1;
  const scale = pageHeight / height;
  return scale >= MIN_FIT_SCALE ? scale : null;
}

/** react-to-print `print` hook: re-lay the copied bill at A4 width, fit it to one page, print. */
export async function printFitToA4(iframe: HTMLIFrameElement): Promise<void> {
  const win = iframe.contentWindow;
  const body = iframe.contentDocument?.body;
  if (!win || !body) return;
  iframe.style.width = `${A4_CONTENT_PX}px`;
  body.style.width = `${A4_CONTENT_PX}px`;
  await new Promise((resolve) => win.requestAnimationFrame(() => resolve(null)));
  const scale = fitScale(body.scrollHeight);
  // zoom (not transform) also shrinks the layout box, so the browser doesn't add a blank page.
  if (scale !== null && scale < 1) body.style.setProperty('zoom', String(Math.floor(scale * 1000) / 1000));
  win.focus();
  win.print();
}
