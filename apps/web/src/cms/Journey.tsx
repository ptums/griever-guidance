import { createPortal } from 'react-dom';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Info } from '@phosphor-icons/react/Info';
import { checklistDetail, fill, screenCopy } from '@griever/copy';
import type { ChecklistItemId, ChecklistItemState, SectionKey } from '@griever/shared';
import type { Session, SessionPatch } from '@griever/hooks';
import { CallsTracker, OpenClaims } from './CallsTracker';
import { CopiesCounter } from './CopiesCounter';
import { isTracked, readCalls, writeCalls } from './callsStorage';
import type { CallRow, TrackedItem } from './callsStorage';
import { useJourneyTopSlot } from './CmsShell';
import { EmptySection } from './EmptySection';
import { ItemStateToggles } from './checklist/ItemStateToggles';
import { buildJourney, itemsForSection, journeyParts, partProgress, stepDone } from './journeySteps';
import type { JourneyPart, JourneyStep } from './journeySteps';
import { readStep, writeStep } from './sectionStepStorage';
import { paths } from '../routes/paths';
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
 * How full one part's segment is. The bar shows where you are, never what is finished (the step list
 * carries that), so a part you moved past is "behind", not done.
 */
function segmentFill(part: JourneyPart, index: number): { state: 'behind' | 'current' | 'todo'; percent: number } {
  if (index > part.end) {
    return { state: 'behind', percent: 100 };
  }
  if (index < part.start) {
    return { state: 'todo', percent: 0 };
  }
  const count = part.end - part.start + 1;
  return { state: 'current', percent: ((index - part.start + 1) / count) * 100 };
}

/** The quiet mark after a step's name: done, started, or nothing. Never colour alone; the text is read out. */
function DoneMark({ state }: { state: 'done' | 'started' | 'none' }) {
  if (state === 'none') {
    return null;
  }
  return (
    <span className="jr-steplist-state" data-state={state}>
      {state === 'done' ? copy.stepDone : copy.stepStarted}
    </span>
  );
}

/**
 * Every step, grouped by part, as buttons that jump straight there. The current step is marked, and each
 * step shows how far it is from what is saved, so a returning person can find what is left at a glance.
 */
function StepList({ id, steps, index, person, onJump }: { id: string; steps: readonly JourneyStep[]; index: number; person: Session; onJump: (next: number) => void }) {
  const parts = journeyParts(steps);
  return (
    <nav id={id} aria-label={copy.allStepsLabel} className="jr-steplist">
      <ol className="m-0 flex list-none flex-col gap-4 p-0">
        {parts.map((part) => (
          <li key={part.key}>
            <p className="jr-steplist-part m-0">{part.name}</p>
            <ol className="m-0 flex list-none flex-col p-0">
              {steps.slice(part.start, part.end + 1).map((step, i) => {
                const at = part.start + i;
                const here = at === index;
                return (
                  <li key={step.key}>
                    <button
                      type="button"
                      className="jr-steplist-item"
                      aria-current={here ? 'step' : undefined}
                      onClick={() => onJump(at)}
                    >
                      <span>{step.kind === 'section' ? step.pageName : step.kind === 'intro' ? copy.introListName : step.name}</span>
                      {here ? <span className="jr-steplist-here">{copy.youAreHere}</span> : <DoneMark state={stepDone(step, person)} />}
                    </button>
                  </li>
                );
              })}
            </ol>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/**
 * The one progress bar for the whole journey: one segment per part, then "Part n of 5" below it. With onJump,
 * a "See all steps" toggle opens the full list so a person can go straight to what is on their mind.
 */
export function JourneyProgress({ steps, index, person, onJump, onToday, startWithList }: { steps: readonly JourneyStep[]; index: number; person?: Session; onJump?: (next: number) => void; onToday?: () => void; startWithList?: boolean }) {
  const { parts, text, valueText } = partProgress(steps, index);
  const [open, setOpen] = useState(startWithList ?? false);
  const listId = useId();
  return (
    <div className="flex flex-col gap-2 gg-print-hide">
      <div
        role="progressbar"
        aria-label={copy.progressLabel}
        aria-valuemin={1}
        aria-valuemax={steps.length}
        aria-valuenow={index + 1}
        aria-valuetext={valueText}
        className="jr-parts flex w-full gap-1.5"
      >
        {parts.map((part) => {
          const { state, percent } = segmentFill(part, index);
          return (
            <div key={part.key} className="jr-part h-2 flex-1 overflow-hidden rounded-full bg-black/10" data-state={state}>
              <div className="jr-part-fill h-full bg-v2-link" style={{ width: `${percent}%` }} />
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <p className="gg-hint m-0">{text}</p>
        <span className="flex items-center gap-2">
          {onToday ? (
            <button type="button" className="gg-btn-tertiary min-h-[44px]" onClick={onToday}>
              {copy.backToToday}
            </button>
          ) : null}
          {onJump ? (
            <button
              type="button"
              className="gg-btn-tertiary min-h-[44px]"
              aria-expanded={open}
              aria-controls={listId}
              onClick={() => setOpen((was) => !was)}
            >
              {open ? copy.hideSteps : copy.allSteps}
            </button>
          ) : null}
        </span>
      </div>
      {onJump && person && open ? (
        <StepList
          id={listId}
          steps={steps}
          index={index}
          person={person}
          onJump={(next) => {
            setOpen(false);
            onJump(next);
          }}
        />
      ) : null}
    </div>
  );
}

/** Draws the given header in the shell's slot above the h1 when there is one; otherwise in place. */
export function AtTopSlot({ children }: { children: ReactNode }) {
  const slot = useJourneyTopSlot();
  return slot ? createPortal(children, slot) : <>{children}</>;
}

/** Draws the progress in the shell's slot above the h1 when there is one; otherwise in place (the journey on its own). */
function ProgressAtTop({ steps, index, person, onJump, onToday, startWithList }: { steps: readonly JourneyStep[]; index: number; person?: Session; onJump?: (next: number) => void; onToday?: () => void; startWithList?: boolean }) {
  return (
    <AtTopSlot>
      <JourneyProgress steps={steps} index={index} person={person} onJump={onJump} onToday={onToday} startWithList={startWithList} />
    </AtTopSlot>
  );
}

/** The items whose label leads to a page of its own. */
const ITEM_LINKS: Partial<Record<ChecklistItemId, string>> = {
  'flowers-programs-music': paths.flowers(),
  'thank-you-notes': paths.flowers(),
};

const TIP = 'jr-tip ml-12 flex flex-col gap-2 border border-v2-field-edge bg-v2-wash p-3';

/**
 * A list of checklist items with their saved ticks. Each item has a short tip: what it is for and how to get
 * it done. A mouse over the row peeks at it (the tip floats after a short wait, and the pointer passes through
 * it to the rows below). The About button pins it into the page, where a phone and a screen reader can read
 * it. One tip at a time; Escape puts it away.
 *
 * With a `person`, an item that means "tell several companies" also carries the calls tracker (words to say
 * and a list of names with a status each), "Follow up on claims" lists the claims still open, and the death
 * certificates item carries a counter for how many certified copies to ask for.
 */
export function CheckOffList({
  items,
  checklist,
  onChange,
  person,
}: {
  items: readonly ChecklistItemId[];
  checklist: Session['checklist'];
  person?: Session;
  onChange: (id: ChecklistItemId, state: ChecklistItemState | null) => void;
}) {
  const prefix = useId();
  const [pinned, setPinned] = useState<ChecklistItemId | null>(null);
  const [peeked, setPeeked] = useState<ChecklistItemId | null>(null);
  const [tracking, setTracking] = useState<ChecklistItemId | null>(null);
  const personId = person?.id;
  const [calls, setCalls] = useState(() => (personId ? readCalls(personId) : {}));
  function saveRows(item: TrackedItem, rows: CallRow[]) {
    const next = { ...calls, [item]: rows };
    setCalls(next);
    if (personId) {
      writeCalls(personId, next);
    }
  }
  return (
    <ul
      className="m-0 flex list-none flex-col gap-1 p-0"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          setPinned(null);
          setPeeked(null);
        }
      }}
    >
      {items.map((id) => {
        const labelId = `${prefix}-${id}`;
        const tipId = `${labelId}-tip`;
        const label = checklistCopy.items[id];
        const href = ITEM_LINKS[id];
        const tip = checklistDetail(id)?.tip;
        const open = pinned === id;
        return (
          <li
            key={id}
            className="relative m-0"
            // A finger also fires hover events; only a real mouse peeks.
            onPointerEnter={(event) => {
              if (event.pointerType === 'mouse') {
                setPeeked(id);
              }
            }}
            onPointerLeave={() => setPeeked(null)}
          >
            <ItemStateToggles
              variant="row"
              groupLabel={label}
              labelId={labelId}
              state={checklist?.[id] ?? null}
              onChange={(state) => onChange(id, state)}
            >
              <span id={labelId} className="min-w-0 flex-1 py-2">
                {href ? (
                  <a href={href} className="text-v2-link underline">
                    {label}
                  </a>
                ) : (
                  label
                )}
              </span>
              {tip ? (
                <button
                  type="button"
                  className="gg-btn-tertiary flex size-11 shrink-0 items-center justify-center"
                  aria-label={fill(copy.tipButton, { item: label })}
                  aria-expanded={open}
                  aria-controls={tipId}
                  onClick={() => {
                    setPinned(open ? null : id);
                    // A mouse is over the row at this moment: without this, a tip just closed would stay up as a peek.
                    setPeeked(null);
                  }}
                >
                  <Info size={22} aria-hidden="true" />
                </button>
              ) : null}
            </ItemStateToggles>
            {tip ? (
              <div
                id={tipId}
                // An open tracker makes the row tall, and the peek floats under the whole row: no peek then.
                hidden={!open && (peeked !== id || tracking === id)}
                className={open ? TIP : `${TIP} gg-enter pointer-events-none absolute left-0 right-0 top-full z-10 shadow-md [animation-delay:250ms]`}
              >
                {tip.map((paragraph) => (
                  <p key={paragraph} className="m-0">
                    {paragraph}
                  </p>
                ))}
              </div>
            ) : null}
            {person && isTracked(id) ? (
              <CallsTracker
                item={id}
                person={person}
                rows={calls[id] ?? []}
                open={tracking === id}
                onToggle={() => {
                  setTracking(tracking === id ? null : id);
                  setPeeked(null);
                }}
                onRows={(rows) => saveRows(id, rows)}
              />
            ) : null}
            {person && id === 'follow-up-claims' ? <OpenClaims calls={calls} /> : null}
            {person && id === 'death-certificates' ? (
              <CopiesCounter
                personId={person.id}
                calls={calls}
                open={tracking === id}
                onToggle={() => {
                  setTracking(tracking === id ? null : id);
                  setPeeked(null);
                }}
              />
            ) : null}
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
      <CheckOffList items={items} checklist={person.checklist} onChange={onChange} person={person} />
    </section>
  );
}

export interface JourneyHandlers {
  person: Session;
  onSectionChange: (section: SectionKey, patch: SessionPatch) => void;
  onReadyChange: (section: SectionKey, ready: boolean) => void;
  onChecklistChange: (id: ChecklistItemId, state: ChecklistItemState | null) => void;
}
type Props = JourneyHandlers;

/** One page of the journey: the current part (or wizard step) and nothing else. */
export function StepBody({ step, person, onSectionChange, onReadyChange, onChecklistChange }: Props & { step: JourneyStep }) {
  if (step.kind === 'intro') {
    const intro = copy.partIntros[step.partKey];
    return (
      <section className="flex flex-col gap-4">
        <h2 data-journey-heading="" tabIndex={-1} className="m-0">
          {step.name}
        </h2>
        <p className="m-0">{intro.body}</p>
        <ul className="m-0 flex list-disc flex-col gap-1 pl-5">
          {intro.items.map((item) => (
            <li key={item} className="m-0">
              {item}
            </li>
          ))}
        </ul>
      </section>
    );
  }
  if (step.kind === 'check') {
    return (
      <section className="flex flex-col gap-4">
        <h2 data-journey-heading="" tabIndex={-1} className="m-0">
          {step.name}
        </h2>
        <p className="m-0">{copy.checkOnlyIntro}</p>
        <CheckOffList items={step.items} checklist={person.checklist} onChange={onChecklistChange} person={person} />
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
export function Journey({ onToday, startWithList, ...props }: Props & { onToday?: () => void; startWithList?: boolean }) {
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
  }, [index, finished]);

  /** The complete screen and the way back from it. Focus follows, as it does between steps. */
  function finish(done: boolean) {
    moved.current = true;
    setFinished(done);
  }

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
      <ProgressAtTop steps={steps} index={index} person={person} onJump={go} onToday={onToday} startWithList={startWithList} />
      {/* The step and its Back / Next share one card. */}
      <div className="jr-card flex flex-col gap-6">
        {finished ? (
          // The last step's "Done for today" opens this screen in place of the step.
          <div className="gg-enter flex min-h-[min(50vh,30rem)] flex-col justify-center">
            <section className="flex flex-col gap-4">
              <h2 data-journey-heading="" tabIndex={-1} className="m-0">
                {copy.completeTitle}
              </h2>
              <p className="m-0">{copy.completeBody}</p>
            </section>
          </div>
        ) : (
          // A floor on the page height keeps Back and Next in the same place on short pages.
          <div key={bodyKey} className="gg-enter min-h-[min(50vh,30rem)]">
            <StepBody {...props} step={step} />
          </div>
        )}
        {/* On a phone this bar stays at the bottom of the screen, in thumb reach, and Next fills the row. */}
        <div role="group" aria-label={copy.barLabel} className="jr-navbar flex items-center gap-3 gg-print-hide">
          {finished ? (
            <button type="button" className="gg-btn gg-btn-secondary min-h-[44px]" onClick={() => finish(false)}>
              {copy.completeBack}
            </button>
          ) : (
            <>
              {first ? null : (
                <button type="button" className="gg-btn gg-btn-secondary min-h-[44px]" onClick={() => go(index - 1)}>
                  {copy.back}
                </button>
              )}
              {last ? (
                <button type="button" className="gg-btn gg-btn-primary jr-next ml-auto min-h-[44px]" onClick={() => finish(true)}>
                  {copy.finish}
                </button>
              ) : (
                <>
                  {/* Everything saves as it is typed, so skipping loses nothing. Saying so out loud takes the pressure off.
                      Only pages that ask for writing have it: on the rest, a second button that does the same is one choice too many. */}
                  {step.kind === 'section' ? (
                    <button type="button" className="gg-btn-tertiary jr-skip ml-auto min-h-[44px]" onClick={() => go(index + 1)}>
                      {copy.skip}
                    </button>
                  ) : null}
                  <button type="button" className={`gg-btn gg-btn-primary jr-next min-h-[44px]${step.kind === 'section' ? '' : ' ml-auto'}`} onClick={() => go(index + 1)}>
                    {copy.next}
                  </button>
                </>
              )}
            </>
          )}
        </div>
        {/* On every page, not only the last: permission to stop is part of the design, so it is never out of reach. */}
        {finished ? null : <p className="gg-hint m-0 gg-print-hide">{copy.savedNote}</p>}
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
