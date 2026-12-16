import { screenCopy } from '@griever/copy';
import type { ChecklistFields, ChecklistItemId, ChecklistItemState } from '@griever/shared';
import { ChecklistRows } from '../../lib/ChecklistRows';
import { DeathCertificateCard, NO_REMINDER_LINE } from '../../lib/DeathCertificateCard';
import { PhaseList } from './PhaseList';

const copy = screenCopy('cmsChecklist');

interface Props {
  checklist: ChecklistFields['checklist'];
  onSetItem: (id: ChecklistItemId, state: ChecklistItemState | null) => void;
  onOpenItem: (id: ChecklistItemId) => void;
  /** The page's heading level for the phases and the certificate card. The page's h1 is above, so 2. */
  headingLevel?: 2 | 3;
  /** The item just returned to: its phase opens so focus can land on its row. */
  ensureOpenItem?: ChecklistItemId | null;
  /** Nobody is saved yet: every phase and item, no ticks, and a line saying ticks are kept once you start. */
  preview?: false | 'owner' | 'member';
}

/**
 * The body of the CMS checklist panel. The page supplies the h1. Phase headings are h3 unless
 * `headingLevel` says 2 (the checklist page, where nothing sits between). The device-only ticks stay as they were; the phases are saved on the record.
 */
export function ChecklistPanel({ checklist, onSetItem, onOpenItem, headingLevel = 3, ensureOpenItem = null, preview = false }: Props) {
  return (
    <div className="flex flex-col gap-6">
      <p className="gg-hint m-0">{copy.subtitle}</p>
      <div className="gg-panel flex flex-col gap-4 [&_.gg-card]:bg-transparent [&_.gg-card]:p-0 [&_.gg-card]:border-0 [&_.gg-card]:shadow-none">
        <p className="m-0">{copy.intro}</p>
        <DeathCertificateCard asHeading headingLevel={headingLevel} />
        {preview ? <p className="gg-hint m-0">{preview === 'member' ? copy.previewLineMember : copy.previewLine}</p> : null}
      </div>
      <PhaseList
        checklist={checklist}
        onOpen={onOpenItem}
        level={headingLevel}
        ensureOpen={ensureOpenItem}
        onChange={onSetItem}
        gather={preview ? undefined : <ChecklistRows />}
        readOnly={Boolean(preview)}
      />
      <p className="gg-reassure m-0 text-center">{NO_REMINDER_LINE}</p>
    </div>
  );
}
