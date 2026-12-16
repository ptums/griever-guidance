import { createPortal } from 'react-dom';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { screenCopy } from '@griever/copy';
import type { ChecklistItemId, ChecklistItemState, SectionKey } from '@griever/shared';
import type { Session, SessionPatch } from '@griever/hooks';
import { useJourneyTopSlot } from './CmsShell';
import { EmptySection } from './EmptySection';
import { ItemStateToggles } from './checklist/ItemStateToggles';
import { buildJourney, itemsForSection, journeyProgress } from './journeySteps';
import type { JourneyStep } from './journeySteps';
import { readStep, writeStep } from './sectionStepStorage';
import { AnnouncementSection } from './sections/AnnouncementSection';
import { ObituarySection } from './sections/ObituarySection';
import { PersonSection } from './sections/PersonSection';
import { ServiceSection } from './sections/ServiceSection';
import { ThanksSection } from './sections/ThanksSection';

const copy = screenCopy('journey');
const checklistCopy = screenCopy('cmsChecklist');

/** The step is kept under this key prefix, per person on this device. It is never synced. */
export const JOURNEY_STORAGE_PREFIX = 'gg.journeyStep.v1';

/** The one progress bar for the whole journey: the bar first, then the step text below it in the hint style. */
export function JourneyProgress({ steps, index }: { steps: readonly JourneyStep[]; index: number }) {
  const { n, total, text, percent } = journeyProgress(steps, index);
  return (
    <div className="flex flex-col gap-2 gg-print-hide">
      <div
        role="progressbar"
        aria-label={copy.progressLabel}
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={n}
        aria-valuetext={text}
        className="h-2 w-full overflow-hidden rounded-full border border-v2-field-edge bg-black/10"
      >
        <div className="h-full bg-v2-link" style={{ width: `${percent}%` }} />
      </div>
      <p className="gg-hint m-0">{text}</p>
    </div>
  );
}

/** Draws the progress in the shell's slot above the h1 when there is one; otherwise in place (the journey on its own). */
function ProgressAtTop({ steps, index }: { steps: readonly JourneyStep[]; index: number }) {
  const slot = useJourneyTopSlot();
  const progress = <JourneyProgress steps={steps} index={index} />;
  return slot ? createPortal(progress, slot) : progress;
}

/** A list of checklist items with their saved ticks. The labels are plain text: nothing here leads away. */
function CheckOffList({
  items,
  checklist,
  onChange,
}: {
  items: readonly ChecklistItemId[];
  checklist: Session['checklist'];
  onChange: (id: ChecklistItemId, state: ChecklistItemState | null) => void;
}) {
  const prefix = useId();
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0">
      {items.map((id) => {
        const labelId = `${prefix}-${id}`;
        return (
          <li key={id} className="m-0">
            <ItemStateToggles
              variant="row"
              groupLabel={checklistCopy.items[id]}
              labelId={labelId}
              state={checklist?.[id] ?? null}
              onChange={(state) => onChange(id, state)}
            >
              <span id={labelId} className="min-w-0 flex-1 py-2">
                {checklistCopy.items[id]}
              </span>
            </ItemStateToggles>
          </li>
        );
      })}
    </ul>
  );
}

/** The short block under a part's writing: the checklist items that belong to it. */
function CheckOffBlock({ section, person, onChange }: { section: SectionKey; person: Session; onChange: Props['onChecklistChange'] }) {
  const items = itemsForSection(section);
  const titleId = useId();
  if (items.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-2">
      <h3 id={titleId} className="m-0 text-base font-semibold">
        {copy.checkOffTitle}
      </h3>
      <p className="gg-hint m-0">{copy.checkOffIntro}</p>
      <CheckOffList items={items} checklist={person.checklist} onChange={onChange} />
    </section>
  );
}

interface Props {
  person: Session;
  onSectionChange: (section: SectionKey, patch: SessionPatch) => void;
  onReadyChange: (section: SectionKey, ready: boolean) => void;
  onChecklistChange: (id: ChecklistItemId, state: ChecklistItemState | null) => void;
}

/** One page of the journey: the current part (or wizard step) and nothing else. */
function StepBody({ step, person, onSectionChange, onReadyChange, onChecklistChange }: Props & { step: JourneyStep }) {
  if (step.kind === 'check') {
    return (
      <section className="flex flex-col gap-4">
        <h2 data-journey-heading="" tabIndex={-1} className="m-0">
          {step.name}
        </h2>
        <p className="m-0">{copy.checkOnlyIntro}</p>
        <CheckOffList items={step.items} checklist={person.checklist} onChange={onChecklistChange} />
      </section>
    );
  }
  const { section } = step;
  const change = (patch: SessionPatch) => onSectionChange(section, patch);
  const ready = (value: boolean) => onReadyChange(section, value);
  // The wizard parts draw their own h2 (the wizard step); the others get one here.
  const hasWizard = step.wizardKey !== undefined;
  return (
    <div className="flex flex-col gap-6">
      {hasWizard ? <p className="gg-hint m-0">{step.part}</p> : null}
      <section className="flex flex-col gap-4">
        {hasWizard ? null : (
          <h2 data-journey-heading="" tabIndex={-1} className="m-0">
            {step.part}
          </h2>
        )}
        {section === 'person' ? (
          <PersonSection values={person} onChange={change} />
        ) : section === 'announcement' ? (
          <AnnouncementSection values={person} onChange={change} onReadyChange={ready} />
        ) : section === 'service' ? (
          <ServiceSection personId={person.id} values={person} onChange={change} onReadyChange={ready} journeyStep={step.wizardKey} />
        ) : section === 'obituary' ? (
          <ObituarySection
            personId={person.id}
            values={person}
            onChange={change}
            onServiceChange={(patch) => onSectionChange('service', patch)}
            onPersonChange={(patch) => onSectionChange('person', patch)}
            onReadyChange={ready}
            journeyStep={step.wizardKey}
          />
        ) : (
          <ThanksSection values={person} onChange={change} onReadyChange={ready} />
        )}
      </section>
      {step.lastOfPart ? <CheckOffBlock section={section} person={person} onChange={onChecklistChange} /> : null}
    </div>
  );
}

/**
 * The editor as one linear journey for one person, one page at a time. It draws the one progress bar and
 * the one Back/Next bar; the Service and Obituary wizards run in controlled mode inside it.
 */
export function Journey(props: Props) {
  const { person } = props;
  const steps = useMemo(() => buildJourney(), []);
  const keys = useMemo(() => steps.map((s) => s.key), [steps]);
  const [index, setIndex] = useState(() => readStep(JOURNEY_STORAGE_PREFIX, person.id, keys));
  const [finished, setFinished] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  // Focus moves only after the person changes the step, never on first load.
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) {
      return;
    }
    const heading = container.current?.querySelector<HTMLElement>('[data-journey-heading]');
    heading?.focus({ preventScroll: true });
    // Every page opens at the same place, the top, whatever its length, so nothing jumps between steps.
    window.scrollTo?.({ top: 0 });
  }, [index]);

  function go(next: number) {
    moved.current = true;
    setFinished(false);
    setIndex(next);
    writeStep(JOURNEY_STORAGE_PREFIX, person.id, steps[next].key);
  }

  const step = steps[index];
  const first = index === 0;
  const last = index === steps.length - 1;
  // Section parts keep one mounted section across their wizard steps, so a half-typed field is not lost between steps.
  const bodyKey = step.kind === 'section' ? step.section : step.key;
  return (
    <div ref={container} className="flex flex-col gap-6">
      <ProgressAtTop steps={steps} index={index} />
      {/* The step and its Back / Next share one card. */}
      <div className="jr-card flex flex-col gap-6">
        {/* A floor on the page height keeps Back and Next in the same place on short pages. */}
        <div key={bodyKey} className="gg-enter min-h-[min(50vh,30rem)]">
          <StepBody {...props} step={step} />
        </div>
        {finished ? (
          <p role="status" className="m-0">
            {copy.finishedNote}
          </p>
        ) : null}
        <div role="group" aria-label={copy.barLabel} className="flex flex-wrap items-center gap-3 gg-print-hide">
          {first ? null : (
            <button type="button" className="gg-btn gg-btn-secondary min-h-[44px]" onClick={() => go(index - 1)}>
              {copy.back}
            </button>
          )}
          {last ? (
            <button type="button" className="gg-btn gg-btn-primary ml-auto min-h-[44px]" onClick={() => setFinished(true)}>
              {copy.finish}
            </button>
          ) : (
            <button type="button" className="gg-btn gg-btn-primary ml-auto min-h-[44px]" onClick={() => go(index + 1)}>
              {copy.next}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Nobody saved: the journey opens on its first step. An owner can start from here; a member never can (C11). */
export function JourneyEmpty({ canCreate, holding, onCreate }: { canCreate: boolean; holding: boolean; onCreate: () => void }) {
  const steps = useMemo(() => buildJourney(), []);
  return (
    <div className="flex flex-col gap-6">
      <ProgressAtTop steps={steps} index={0} />
      <section className="flex flex-col gap-4">
        <h2 tabIndex={-1} className="m-0">
          {steps[0].kind === 'section' ? steps[0].part : steps[0].name}
        </h2>
        <EmptySection canCreate={canCreate} holding={holding} onCreate={onCreate} />
      </section>
    </div>
  );
}
