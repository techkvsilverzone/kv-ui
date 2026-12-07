/**
 * Saves a rendered bill/receipt element as an A4 PDF. The libraries load on first use, so pages
 * that never download a PDF don't pay for them.
 */
export async function downloadPdf(element: HTMLElement, filename: string): Promise<void> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
  const canvas = await html2canvas(element, { scale: 2, backgroundColor: '#ffffff', useCORS: true });
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const margin = 10;
  const width = 210 - margin * 2;
  const height = (canvas.height * width) / canvas.width;
  const image = canvas.toDataURL('image/jpeg', 0.92);
  const band = 297 - margin * 2;
  // shortcut: long bills are cut into page-height bands, so a table row can split across pages; fine for receipts and ledgers.
  for (let page = 0; page * band < height; page++) {
    if (page > 0) pdf.addPage();
    pdf.addImage(image, 'JPEG', margin, margin - page * band, width, height);
    // Blank the margins so each page shows only its own band.
    pdf.setFillColor(255, 255, 255);
    pdf.rect(0, 0, 210, margin, 'F');
    pdf.rect(0, 297 - margin, 210, margin, 'F');
  }
  pdf.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}
