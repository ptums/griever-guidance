import type { ChecklistItemId } from '@griever/shared';
import type { Session } from '@griever/hooks';
import { partOf, stepDone } from './journeySteps';
import type { JourneyStep } from './journeySteps';

/**
 * One sitting is what one person can face in one short visit: a couple of pages that ask for
 * writing or decisions (while there is energy), then a handful of one-tap ticks (to wind down),
 * then rest. The numbers follow that arc, not the length of the journey.
 */
export const PAGES_PER_SITTING = 2;
/** With little ticking left, a third page fills the visit instead. */
export const PAGES_WHEN_FEW_TICKS = 3;
export const TICKS_PER_SITTING = 5;
/** Fewer ticks than this left means the visit leans on pages instead. */
const FEW_TICKS = 4;

/** Today's plan: a part's starter screen when its part is new, the pages to fill in, then the ticks. */
export interface Sitting {
  /** The starter screen of the first page's part, the first time that part comes up. */
  intro: JourneyStep | null;
  pages: JourneyStep[];
  ticks: ChecklistItemId[];
}

/** The keys of pages this person has pressed Next on in a sitting: taken care of, not offered again. It never syncs. */
export const HANDLED_STORAGE_PREFIX = 'gg.sittingHandled.v1';
/** Today's plan and the place in it, per person on this device. It never syncs. */
export const PLAN_STORAGE_PREFIX = 'gg.sittingPlan.v1';

function handledKey(personId: string): string {
  return `${HANDLED_STORAGE_PREFIX}.${personId}`;
}

function planKey(personId: string): string {
  return `${PLAN_STORAGE_PREFIX}.${personId}`;
}

/** The page keys already taken care of in a sitting. Broken storage reads as none. */
export function readHandled(personId: string): string[] {
  try {
    const raw = window.localStorage.getItem(handledKey(personId));
    const parsed: unknown = raw === null ? [] : JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

/** Records one more page as taken care of. A storage failure is ignored. */
export function writeHandled(personId: string, key: string): void {
  try {
    const keys = readHandled(personId);
    if (!keys.includes(key)) {
      window.localStorage.setItem(handledKey(personId), JSON.stringify([...keys, key]));
    }
  } catch {
    // Blocked or full storage: the page may be offered again, which loses nothing.
  }
}

/**
 * Builds today's sitting from what is left: the next pages not yet taken care of (in journey order),
 * then the next unticked items from the check-off pages. Items a section page carries are never in
 * the ticks (they live on their part's last page), so nothing shows twice.
 */
export function buildSitting(steps: readonly JourneyStep[], person: Session, handled: readonly string[]): Sitting {
  const openPages = steps.filter(
    (step) => step.kind === 'section' && stepDone(step, person) !== 'done' && !handled.includes(step.key),
  );
  const openTicks = steps.flatMap((step) =>
    step.kind === 'check' ? step.items.filter((id) => person.checklist?.[id] === undefined) : [],
  );
  const pages = openPages.slice(0, openTicks.length < FEW_TICKS ? PAGES_WHEN_FEW_TICKS : PAGES_PER_SITTING);
  // A new part opens with its starter screen, once: pressing Next on it puts it in handled.
  const first = pages[0];
  const intro =
    first === undefined
      ? null
      : (steps.find((step) => step.kind === 'intro' && partOf(step) === partOf(first) && !handled.includes(step.key)) ?? null);
  return { intro, pages, ticks: openTicks.slice(0, TICKS_PER_SITTING) };
}

/** A date like 2026-12-16, in this device's own time: a visit belongs to the person's day, not UTC's. */
export function localDay(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

interface StoredPlan {
  day: string;
  introKey: string | null;
  pageKeys: string[];
  ticks: ChecklistItemId[];
  index: number;
}

function parsePlan(raw: string | null): StoredPlan | null {
  if (raw === null) {
    return null;
  }
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== 'object' || parsed === null) {
    return null;
  }
  const plan = parsed as Partial<StoredPlan>;
  if (typeof plan.day !== 'string' || !Array.isArray(plan.pageKeys) || !Array.isArray(plan.ticks) || typeof plan.index !== 'number') {
    return null;
  }
  // A plan saved before starter screens existed has no introKey; it reads as stale and is rebuilt.
  if (typeof plan.introKey !== 'string' && plan.introKey !== null) {
    return null;
  }
  return plan as StoredPlan;
}

/**
 * Today's saved plan with the place in it, so closing the tab mid-visit loses nothing. A plan from
 * another day, with an unknown page key, or from broken storage reads as none: a fresh one is built.
 */
export function readPlan(personId: string, steps: readonly JourneyStep[], day: string): { sitting: Sitting; index: number } | null {
  try {
    const plan = parsePlan(window.localStorage.getItem(planKey(personId)));
    if (plan === null || plan.day !== day) {
      return null;
    }
    const pages = plan.pageKeys.map((key) => steps.find((s) => s.key === key));
    if (pages.some((page) => page === undefined || page.kind !== 'section')) {
      return null;
    }
    const intro = plan.introKey === null ? null : steps.find((s) => s.key === plan.introKey);
    if (intro !== null && (intro === undefined || intro.kind !== 'intro')) {
      return null;
    }
    const sitting = { intro: intro ?? null, pages: pages as JourneyStep[], ticks: plan.ticks };
    const units = (sitting.intro === null ? 0 : 1) + sitting.pages.length + (sitting.ticks.length > 0 ? 1 : 0);
    return { sitting, index: Math.min(Math.max(plan.index, 0), units) };
  } catch {
    return null;
  }
}

/** Saves today's plan and the place in it. A failure is ignored: tomorrow simply starts fresh. */
export function writePlan(personId: string, day: string, sitting: Sitting, index: number): void {
  try {
    const plan: StoredPlan = {
      day,
      introKey: sitting.intro === null ? null : sitting.intro.key,
      pageKeys: sitting.pages.map((p) => p.key),
      ticks: [...sitting.ticks],
      index,
    };
    window.localStorage.setItem(planKey(personId), JSON.stringify(plan));
  } catch {
    // Blocked or full storage: the visit still works, it just starts over next time.
  }
}
