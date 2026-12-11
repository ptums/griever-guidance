import { useState } from 'react';
import { screenCopy } from '@griever/copy';
import { downloadObituaryPdf } from '../../lib/obituaryPdf';

const copy = screenCopy('cmsObituary');

interface Props {
  personName: string;
  text: string;
  memorial: string;
}

/** Download PDF and Print for the Review step. The PDF is built on this device; nothing is sent. */
export function ObituaryActions({ personName, text, memorial }: Props) {
  const [failed, setFailed] = useState(false);

  async function download() {
    setFailed(false);
    try {
      await downloadObituaryPdf({ personName, text, memorial });
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className="flex flex-col gap-3 gg-print-hide">
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className="gg-btn gg-btn-secondary min-h-[44px]"
          onClick={() => void download()}
        >
          {copy.downloadPdf}
        </button>
        <button
          type="button"
          className="gg-btn gg-btn-secondary min-h-[44px]"
          onClick={() => window.print()}
        >
          {copy.print}
        </button>
      </div>
      <div role="status">{failed ? copy.pdfFailed : ''}</div>
    </div>
  );
}
