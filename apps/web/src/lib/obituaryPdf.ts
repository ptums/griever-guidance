import type { jsPDF } from 'jspdf';
import { screenCopy } from '@griever/copy';

const copy = screenCopy('cmsObituary');

export interface ObituaryPdfInput {
  personName: string;
  text: string;
  /** Printed after the obituary when it is not blank. */
  memorial?: string;
}

const MARGIN = 20;
const BODY_SIZE = 12;
const TITLE_SIZE = 20;
const LINE_HEIGHT = 1.4;
const POINT_TO_MM = 0.3528;

/** A safe file name: letters, digits and hyphens only, ending in .pdf. */
export function obituaryFileName(personName: string): string {
  const base = personName
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${base === '' ? 'obituary' : base}.pdf`;
}

/** Builds the PDF in memory. Nothing is sent anywhere. */
export async function buildObituaryPdf({
  personName,
  text,
  memorial,
}: ObituaryPdfInput): Promise<jsPDF> {
  // Loaded here so jsPDF stays out of the main bundle.
  const { jsPDF: JsPdf } = await import('jspdf');
  const doc = new JsPdf({ unit: 'mm', format: 'letter' });
  const title = personName.trim();
  // The title and language let a screen reader and the PDF viewer name the file.
  doc.setDocumentProperties({
    title: title === '' ? copy.pdfTitleFallback : copy.pdfTitle.replace('{name}', title),
  });
  doc.setLanguage('en-US');
  doc.viewerPreferences({ DisplayDocTitle: true });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const width = pageWidth - MARGIN * 2;
  const lineMm = BODY_SIZE * LINE_HEIGHT * POINT_TO_MM;
  let y = MARGIN;

  if (title !== '') {
    doc.setFont('times', 'bold');
    doc.setFontSize(TITLE_SIZE);
    const titleLines: string[] = doc.splitTextToSize(title, width);
    doc.text(titleLines, MARGIN, y + TITLE_SIZE * POINT_TO_MM);
    y += titleLines.length * TITLE_SIZE * LINE_HEIGHT * POINT_TO_MM + 6;
  }

  doc.setFont('times', 'normal');
  doc.setFontSize(BODY_SIZE);

  function writeBlock(block: string) {
    const lines: string[] = doc.splitTextToSize(block, width);
    for (const line of lines) {
      if (y + lineMm > pageHeight - MARGIN) {
        doc.addPage();
        y = MARGIN;
      }
      doc.text(line, MARGIN, y + BODY_SIZE * POINT_TO_MM);
      y += lineMm;
    }
  }

  writeBlock(text);
  if (memorial !== undefined && memorial.trim() !== '') {
    y += lineMm;
    writeBlock(memorial);
  }
  return doc;
}

/** Builds the PDF and starts the download. */
export async function downloadObituaryPdf(
  input: ObituaryPdfInput,
): Promise<void> {
  const doc = await buildObituaryPdf(input);
  doc.save(obituaryFileName(input.personName));
}
