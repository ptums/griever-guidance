import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { screenCopy } from '@griever/copy';
import type { ChecklistItemId, ChecklistItemState, SectionKey } from '@griever/shared';
import type { Session, SessionPatch } from '@griever/hooks';
import { EmptySection } from './EmptySection';
import { ItemStateToggles } from './checklist/ItemStateToggles';
import { buildJourney, chapterLabel, itemsForSection, journeyParts, journeyProgress } from './journeySteps';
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

/**
 * The page marker for the whole journey: "Page 7 of 22" in small caps at the top right of the page, over a row
 * of small ticks, one per part (inked once the part is behind you). The ticks are the progress bar, and they are
 * decoration for the eye: the number is carried by aria-valuenow and the spoken text by aria-valuetext.
 */
export function JourneyProgress({ steps, index }: { steps: readonly JourneyStep[]; index: number }) {
  const { n, total, text, pageText } = journeyProgress(steps, index);
  const { part, parts } = journeyParts(steps, index);
  return (
    <div className="jr-marker gg-print-hide">
      <p className="jr-marker-text m-0">{pageText}</p>
      <div
        role="progressbar"
        aria-label={copy.progressLabel}
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={n}
        aria-valuetext={text}
        className="jr-ticks"
      >
        {Array.from({ length: parts }, (_, i) => (
          <span key={i} className="jr-tick" data-state={i + 1 < part ? 'done' : i + 1 === part ? 'current' : 'todo'} />
        ))}
      </div>
    </div>
  );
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
    <ul className="jr-todo m-0 flex list-none flex-col p-0">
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
              <span id={labelId} className="jr-todo-label min-w-0 flex-1 py-2">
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
      <h3 id={titleId} className="jr-aside-title m-0 text-base font-semibold">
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
function StepBody({ step, label, person, onSectionChange, onReadyChange, onChecklistChange }: Props & { step: JourneyStep; label: string }) {
  if (step.kind === 'check') {
    return (
      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <p className="jr-chapter m-0">{label}</p>
          <h2 data-journey-heading="" tabIndex={-1} className="m-0">
            {step.name}
          </h2>
        </div>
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
      <p className="jr-chapter m-0">{label}</p>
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
 * the one pair of page-turn controls; the Service and Obituary wizards run in controlled mode inside it.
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
    // jsdom has no scrollIntoView.
    heading?.scrollIntoView?.({ block: 'start' });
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
      <JourneyProgress steps={steps} index={index} />
      <div key={bodyKey} className="gg-enter">
        <StepBody {...props} step={step} label={chapterLabel(steps, index)} />
      </div>
      {finished ? (
        <p role="status" className="m-0">
          {copy.finishedNote}
        </p>
      ) : null}
      <div role="group" aria-label={copy.barLabel} className="jr-turns gg-print-hide">
        {first ? (
          <span />
        ) : (
          <button type="button" className="jr-turn gg-btn gg-btn-plain min-h-[44px]" onClick={() => go(index - 1)}>
            <span aria-hidden="true" className="jr-arrow-back">
              ←
            </span>
            {copy.previous}
          </button>
        )}
        {last ? (
          <button type="button" className="jr-turn jr-turn-main gg-btn gg-btn-plain min-h-[44px]" onClick={() => setFinished(true)}>
            {copy.close}
          </button>
        ) : (
          <button type="button" className="jr-turn jr-turn-main gg-btn gg-btn-plain min-h-[44px]" onClick={() => go(index + 1)}>
            {copy.turn}
            <span aria-hidden="true" className="jr-arrow-next">
              →
            </span>
          </button>
        )}
      </div>
    </div>
  );
}

/** Nobody saved: the journey opens on its first step. An owner can start from here; a member never can (C11). */
export function JourneyEmpty({ canCreate, holding, onCreate }: { canCreate: boolean; holding: boolean; onCreate: () => void }) {
  const steps = useMemo(() => buildJourney(), []);
  return (
    <div className="flex flex-col gap-6">
      <JourneyProgress steps={steps} index={0} />
      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <p className="jr-chapter m-0">{chapterLabel(steps, 0)}</p>
          <h2 tabIndex={-1} className="m-0">
            {steps[0].kind === 'section' ? steps[0].part : steps[0].name}
          </h2>
        </div>
        <EmptySection canCreate={canCreate} holding={holding} onCreate={onCreate} />
      </section>
    </div>
  );
}
