import { useEffect, useMemo, useRef, useState } from 'react';
import { fill, screenCopy } from '@griever/copy';
import { AtTopSlot, CheckOffList, Journey, StepBody } from './Journey';
import type { JourneyHandlers } from './Journey';
import { buildJourney } from './journeySteps';
import { buildSitting, localDay, readHandled, readPlan, writeHandled, writePlan } from './sittingPlan';
import type { Sitting } from './sittingPlan';

const copy = screenCopy('journey');

const pageCount = (n: number) => (n === 1 ? copy.pageCountOne : fill(copy.pageCountMany, { n }));
const tickCount = (n: number) => (n === 1 ? copy.tickCountOne : fill(copy.tickCountMany, { n }));

/** The plan in words: what today asks for, and nothing about the length of the whole journey. */
function planText(sitting: Sitting): string {
  const pages = sitting.pages.length;
  const ticks = sitting.ticks.length;
  if (pages > 0 && ticks > 0) {
    return fill(copy.todayPlanBoth, { pages: pageCount(pages), ticks: tickCount(ticks) });
  }
  if (pages > 0) {
    return fill(copy.todayPlanPages, { pages: pageCount(pages) });
  }
  return fill(copy.todayPlanTicks, { ticks: tickCount(ticks) });
}

/** How many units today holds: a part's starter screen when one is due, each page, plus one tick page when there are ticks. */
function unitCount(sitting: Sitting): number {
  return (sitting.intro === null ? 0 : 1) + sitting.pages.length + (sitting.ticks.length > 0 ? 1 : 0);
}

interface Props extends JourneyHandlers {
  /** Opens the full journey (every step, jumpable). */
  onAllSteps: () => void;
}

/**
 * One day's visit: the next couple of pages that ask for writing or decisions, then a handful of
 * one-tap ticks, then rest. The plan is built once per day from what is left and kept on this
 * device, so closing the tab mid-visit loses nothing and tomorrow starts fresh.
 */
export function SittingView(props: Props) {
  const { person, onChecklistChange, onAllSteps } = props;
  const steps = useMemo(() => buildJourney(), []);
  const day = localDay();
  const [{ sitting, index }, setState] = useState(() => {
    const saved = readPlan(person.id, steps, day);
    if (saved !== null) {
      return saved;
    }
    const fresh = buildSitting(steps, person, readHandled(person.id));
    writePlan(person.id, day, fresh, 0);
    return { sitting: fresh, index: 0 };
  });

  const units = unitCount(sitting);
  const resting = index >= units;
  // The starter screen comes first; the page indexes shift past it.
  const offset = sitting.intro === null ? 0 : 1;
  const onIntro = !resting && sitting.intro !== null && index === 0;
  const onTicks = !resting && index >= offset + sitting.pages.length;
  // Caught up: the day opened, or Keep going arrived, with nothing left at all.
  const caughtUp = units === 0;

  const container = useRef<HTMLDivElement>(null);
  // Focus moves only after the person changes the unit, never on first load.
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) {
      return;
    }
    const heading = container.current?.querySelector<HTMLElement>('[data-journey-heading]');
    heading?.focus({ preventScroll: true });
    window.scrollTo?.({ top: 0 });
  }, [index, sitting]);

  function go(next: number) {
    moved.current = true;
    writePlan(person.id, day, sitting, next);
    setState({ sitting, index: next });
  }

  /** Next on a page: taken care of, not offered again. Skip leaves it for another day. */
  function nextFromPage(taken: boolean) {
    if (taken) {
      writeHandled(person.id, sitting.pages[index - offset].key);
    }
    go(index + 1);
  }

  /** Next on a starter screen: read once, never shown again. */
  function nextFromIntro() {
    if (sitting.intro !== null) {
      writeHandled(person.id, sitting.intro.key);
    }
    go(index + 1);
  }

  /** Another round from what is left, in the same visit. Nothing left turns the day into caught up. */
  function keepGoing() {
    moved.current = true;
    const more = buildSitting(steps, person, readHandled(person.id));
    writePlan(person.id, day, more, 0);
    setState({ sitting: more, index: 0 });
  }

  const first = index === 0;
  const body = caughtUp ? (
    <section className="flex flex-col gap-4">
      <h2 data-journey-heading="" tabIndex={-1} className="m-0">
        {copy.caughtUpTitle}
      </h2>
      <p className="m-0">{copy.caughtUpBody}</p>
    </section>
  ) : resting ? (
    <section className="flex flex-col gap-4">
      <h2 data-journey-heading="" tabIndex={-1} className="m-0">
        {copy.restTitle}
      </h2>
      <p className="m-0">{copy.restBody}</p>
    </section>
  ) : onIntro && sitting.intro !== null ? (
    <StepBody {...props} step={sitting.intro} />
  ) : onTicks ? (
    <section className="flex flex-col gap-4">
      <h2 data-journey-heading="" tabIndex={-1} className="m-0">
        {copy.ticksTitle}
      </h2>
      <p className="gg-hint m-0">{copy.ticksIntro}</p>
      <CheckOffList items={sitting.ticks} checklist={person.checklist} onChange={onChecklistChange} />
    </section>
  ) : (
    <StepBody {...props} step={sitting.pages[index - offset]} />
  );

  return (
    <div ref={container} className="flex flex-col gap-6">
      <AtTopSlot>
        <div className="flex flex-col gap-2 gg-print-hide">
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            {/* Once the day is over, the plan line would contradict the rest screen, so the quiet label takes its place. */}
            <p className="gg-hint m-0">{caughtUp || resting ? copy.todayLabel : planText(sitting)}</p>
            <button type="button" className="gg-btn-tertiary min-h-[44px]" onClick={onAllSteps}>
              {copy.allSteps}
            </button>
          </div>
          {!caughtUp && !resting ? <p className="gg-hint m-0">{fill(copy.todayOf, { n: index + 1, total: units })}</p> : null}
        </div>
      </AtTopSlot>
      <div className="jr-card flex flex-col gap-6">
        {/* The card keeps its height so nothing jumps; on the quiet screens the message sits in its middle, not lost at the top. */}
        <div
          key={caughtUp ? 'caught-up' : resting ? 'rest' : onIntro ? 'intro' : onTicks ? 'ticks' : sitting.pages[index - offset].key}
          className={`gg-enter min-h-[min(50vh,30rem)]${caughtUp || resting ? ' flex flex-col justify-center' : ''}`}
        >
          {body}
        </div>
        {caughtUp ? null : (
          <div role="group" aria-label={copy.barLabel} className="jr-navbar flex items-center gap-3 gg-print-hide">
            {first ? null : (
              <button type="button" className="gg-btn gg-btn-secondary min-h-[44px]" onClick={() => go(index - 1)}>
                {copy.back}
              </button>
            )}
            {resting ? (
              <button type="button" className="gg-btn-tertiary ml-auto min-h-[44px]" onClick={keepGoing}>
                {copy.keepGoing}
              </button>
            ) : onIntro ? (
              // A starter screen asks for nothing, so there is nothing to skip: only Next.
              <button type="button" className="gg-btn gg-btn-primary jr-next ml-auto min-h-[44px]" onClick={nextFromIntro}>
                {copy.next}
              </button>
            ) : onTicks ? (
              <button type="button" className="gg-btn gg-btn-primary jr-next ml-auto min-h-[44px]" onClick={() => go(index + 1)}>
                {copy.next}
              </button>
            ) : (
              <>
                {/* Everything saves as it is typed, so skipping loses nothing; a skipped page comes back another day. */}
                <button type="button" className="gg-btn-tertiary jr-skip ml-auto min-h-[44px]" onClick={() => nextFromPage(false)}>
                  {copy.skip}
                </button>
                <button type="button" className="gg-btn gg-btn-primary jr-next min-h-[44px]" onClick={() => nextFromPage(true)}>
                  {copy.next}
                </button>
              </>
            )}
          </div>
        )}
        {resting || caughtUp ? null : <p className="gg-hint m-0 gg-print-hide">{copy.savedNote}</p>}
      </div>
    </div>
  );
}

/**
 * Journey mode's front door: the day-sized visit, with the full journey one click away and the way
 * back just as short. The visit is the default because a grieving person plans a day, not a project.
 */
export function JourneyHome(props: JourneyHandlers) {
  const [mode, setMode] = useState<'today' | 'all'>('today');
  if (mode === 'all') {
    // "See all steps" promised a list, so the journey arrives with its step list already open.
    return <Journey {...props} startWithList onToday={() => setMode('today')} />;
  }
  return <SittingView {...props} onAllSteps={() => setMode('all')} />;
}
