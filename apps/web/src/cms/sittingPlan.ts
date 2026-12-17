import type { ChecklistItemId } from '@griever/shared';
import type { Session } from '@griever/hooks';
import { partOf, stepDone } from './journeySteps';
import type { JourneyStep } from './journeySteps';

/**
 * One sitting is what one person can face in one short visit: the pages that ask for writing or
 * decisions (while there is energy), then a handful of one-tap ticks (to wind down), then rest.
 *
 * A visit is sized by what its pages ask, not by how many there are: about 15 fields. That is two
 * to three of the heaviest pages (six fields each) or four to five light ones. Counted in pages,
 * a one-field page cost a whole day slot and the obituary came up in the second week; counted in
 * fields, the service is planned by day 2 and the obituary is ready to read by day 5, in time for
 * a service held within the week.
 */
export const FIELDS_PER_SITTING = 15;
export const TICKS_PER_SITTING = 5;
/** A page with little or nothing to type (a draft to read, a list to add to) still takes attention. */
const LIGHTEST_PAGE = 2;

/** The fields each page shows, by step key. Sitting.spec renders every page and counts, so this cannot drift. */
export const PAGE_FIELDS: Record<string, number> = {
  person: 3,
  announcement: 1,
  'service:visitation': 3,
  'service:funeral': 6,
  'service:burial': 4,
  'service:reception': 3,
  'service:notes': 1,
  'service:review': 0,
  'obituary:name': 6,
  'obituary:life:personal': 5,
  'obituary:life:education': 4,
  'obituary:life:career': 3,
  'obituary:life:interests': 3,
  'obituary:family': 2,
  'obituary:survivedBy': 0,
  'obituary:precededBy': 0,
  'obituary:service': 6,
  'obituary:review': 1,
  thanks: 1,
};

/** Today's plan: the pages in order, then the ticks. */
export interface Sitting {
  /** The pages to fill in. A part's starter screen sits before that part's first page, the first time the part comes up. */
  pages: JourneyStep[];
  ticks: ChecklistItemId[];
}

/** The keys of pages this person has pressed Next on in a sitting: taken care of, not offered again. It never syncs. */
export const HANDLED_STORAGE_PREFIX = 'gg.sittingHandled.v1';
/** Today's plan and the place in it, per person on this device. It never syncs. */
export const PLAN_STORAGE_PREFIX = 'gg.sittingPlan.v2';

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
 * Builds today's sitting from what is left: the next pages not yet taken care of (in journey order,
 * as many as the visit holds), then the next unticked items from the check-off pages. Items a section page carries are never in
 * the ticks (they live on their part's last page), so nothing shows twice.
 */
export function buildSitting(steps: readonly JourneyStep[], person: Session, handled: readonly string[]): Sitting {
  const openPages = steps.filter(
    (step) => step.kind === 'section' && stepDone(step, person) !== 'done' && !handled.includes(step.key),
  );
  const openTicks = steps.flatMap((step) =>
    step.kind === 'check' ? step.items.filter((id) => person.checklist?.[id] === undefined) : [],
  );
  const pages: JourneyStep[] = [];
  let load = 0;
  for (const page of openPages) {
    load += Math.max(LIGHTEST_PAGE, PAGE_FIELDS[page.key] ?? LIGHTEST_PAGE);
    // The visit stops before it asks for more than it holds. The first page always fits.
    if (load > FIELDS_PER_SITTING && pages.length > 0) {
      break;
    }
    // A new part opens with its starter screen, once, wherever in the visit the part begins: Next on it puts it in handled.
    const intro = steps.find((step) => step.kind === 'intro' && partOf(step) === partOf(page));
    if (intro !== undefined && !handled.includes(intro.key) && !pages.includes(intro)) {
      pages.push(intro);
    }
    pages.push(page);
  }
  return { pages, ticks: openTicks.slice(0, TICKS_PER_SITTING) };
}

/** A date like 2026-12-16, in this device's own time: a visit belongs to the person's day, not UTC's. */
export function localDay(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

interface StoredPlan {
  day: string;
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
    if (pages.some((page) => page === undefined || page.kind === 'check')) {
      return null;
    }
    const sitting = { pages: pages as JourneyStep[], ticks: plan.ticks };
    const units = sitting.pages.length + (sitting.ticks.length > 0 ? 1 : 0);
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
      pageKeys: sitting.pages.map((p) => p.key),
      ticks: [...sitting.ticks],
      index,
    };
    window.localStorage.setItem(planKey(personId), JSON.stringify(plan));
  } catch {
    // Blocked or full storage: the visit still works, it just starts over next time.
  }
}
