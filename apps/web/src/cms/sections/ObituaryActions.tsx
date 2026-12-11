import { useRef, useState } from 'react';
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
  const [busy, setBusy] = useState(false);
  // The ref blocks a second click before the state has re-rendered.
  const building = useRef(false);

  async function download() {
    if (building.current) {
      return;
    }
    building.current = true;
    setBusy(true);
    setFailed(false);
    try {
      await downloadObituaryPdf({ personName, text, memorial });
    } catch {
      setFailed(true);
    } finally {
      building.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 gg-print-hide">
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className="gg-btn gg-btn-secondary min-h-[44px]"
          aria-disabled={busy ? 'true' : undefined}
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
      <div role="status">
        {failed ? (
          <p className="m-0 text-[13px]" style={{ color: 'var(--color-v2-error)' }}>
            {copy.pdfFailed}
          </p>
        ) : null}
      </div>
    </div>
  );
}
