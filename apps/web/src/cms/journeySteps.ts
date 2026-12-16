import { fill, screenCopy } from '@griever/copy';
import { CHECKLIST_ITEM_SECTIONS, CHECKLIST_PHASES, SECTION_ORDER } from '@griever/shared';
import type { ChecklistItemId, ChecklistPhaseKey, SectionKey } from '@griever/shared';
import { navTitle } from './SideNav';
import { OBITUARY_STEPS } from './sections/ObituaryWizard';
import { SERVICE_STEPS } from './sections/ServiceSection';

const copy = screenCopy('journey');
const checklistCopy = screenCopy('cmsChecklist');

/** One page of the journey. A part is a section; the Service and Obituary parts have several pages (their wizard steps). */
export type JourneyStep =
  | {
      kind: 'section';
      key: string;
      section: SectionKey;
      /** The wizard step to show, for the parts that have a wizard. */
      wizardKey?: string;
      /** The part's name, e.g. Service. */
      part: string;
      /** For the progress line: the part, plus the wizard step when there is one. */
      name: string;
      /** The page name on its own (the wizard step, or the part), for lists already grouped by part. */
      pageName: string;
      /** True on the last page of its part. The "Check off" block shows there. */
      lastOfPart: boolean;
    }
  | {
      kind: 'check';
      key: string;
      phase: ChecklistPhaseKey;
      name: string;
      /** The items that no section covers, in this phase. */
      items: readonly ChecklistItemId[];
    };

const WIZARD_STEPS: Partial<Record<SectionKey, readonly { key: string; name: string }[]>> = {
  service: SERVICE_STEPS,
  obituary: OBITUARY_STEPS,
};

/** The earliest phase holding one of the section's items. A section with none (The person) comes first. */
function sectionPhase(section: SectionKey): number {
  const indexes = CHECKLIST_PHASES.flatMap((phase, i) =>
    phase.itemIds.some((id) => CHECKLIST_ITEM_SECTIONS[id] === section) ? [i] : [],
  );
  return indexes.length > 0 ? Math.min(...indexes) : -1;
}

/** The checklist items that belong to a section, in checklist order. */
export function itemsForSection(section: SectionKey): ChecklistItemId[] {
  return CHECKLIST_PHASES.flatMap((phase) => phase.itemIds.filter((id) => CHECKLIST_ITEM_SECTIONS[id] === section));
}

/**
 * The whole journey in the real-world order (SECTION_ORDER), as a flat list. Checklist items no section covers
 * become simple check-off pages, each placed before the first part that belongs to the same phase or a later one.
 */
export function buildJourney(): JourneyStep[] {
  type Slot = { phase: number; rank: number; steps: JourneyStep[] };
  const slots: Slot[] = [];
  SECTION_ORDER.forEach((section, order) => {
    const part = navTitle(section);
    const wizard = WIZARD_STEPS[section];
    const pages = wizard ?? [null];
    const steps: JourneyStep[] = pages.map((page, i) => ({
      kind: 'section',
      key: page ? `${section}:${page.key}` : section,
      section,
      wizardKey: page?.key,
      part,
      name: page ? fill(copy.partStep, { part, step: page.name }) : part,
      pageName: page ? page.name : part,
      lastOfPart: i === pages.length - 1,
    }));
    slots.push({ phase: sectionPhase(section), rank: 1 + order, steps });
  });
  CHECKLIST_PHASES.forEach((phase, i) => {
    const items = phase.itemIds.filter((id) => CHECKLIST_ITEM_SECTIONS[id] === undefined);
    if (items.length > 0) {
      slots.push({
        phase: i,
        rank: 0,
        steps: [{ kind: 'check', key: `check:${phase.key}`, phase: phase.key, name: fill(copy.stepGroupName, { phase: checklistCopy.phases[phase.key] }), items }],
      });
    }
  });
  slots.sort((a, b) => a.phase - b.phase || a.rank - b.rank);
  return slots.flatMap((slot) => slot.steps);
}

/** The values the progress bar and its text use. n is 1-based. */
export function journeyProgress(steps: readonly JourneyStep[], index: number) {
  const n = index + 1;
  const total = steps.length;
  const text = fill(copy.stepOf, { n, total, name: steps[index]?.name ?? '' });
  return { n, total, text, percent: total === 0 ? 0 : (n / total) * 100 };
}

/** The five parts the journey is grouped into, so a tired person sees "Part 1 of 5", not "Step 1 of 22". */
export const JOURNEY_PARTS = ['start', 'telling', 'service', 'obituary', 'after'] as const;
export type JourneyPartKey = (typeof JOURNEY_PARTS)[number];

const PART_NAMES: Record<JourneyPartKey, string> = {
  start: copy.partStart,
  telling: copy.partTelling,
  service: copy.partService,
  obituary: copy.partObituary,
  after: copy.partAfter,
};

const SECTION_PART: Partial<Record<SectionKey, JourneyPartKey>> = {
  person: 'start',
  announcement: 'telling',
  service: 'service',
  obituary: 'obituary',
  thanks: 'after',
};

const PHASE_PART: Partial<Record<ChecklistPhaseKey, JourneyPartKey>> = {
  'right-away': 'start',
  'first-days': 'telling',
  obituary: 'obituary',
};

/** The part a step belongs to. Anything not named above falls into the last part. */
export function partOf(step: JourneyStep): JourneyPartKey {
  if (step.kind === 'section') {
    return SECTION_PART[step.section] ?? 'after';
  }
  return PHASE_PART[step.phase] ?? 'after';
}

export type JourneyPart = { key: JourneyPartKey; name: string; start: number; end: number };

/** The parts in order, each with the index of its first and last step. Parts with no step are left out. */
export function journeyParts(steps: readonly JourneyStep[]): JourneyPart[] {
  const parts: JourneyPart[] = [];
  steps.forEach((step, i) => {
    const key = partOf(step);
    const current = parts.at(-1);
    if (current && current.key === key) {
      current.end = i;
    } else {
      parts.push({ key, name: PART_NAMES[key], start: i, end: i });
    }
  });
  return parts;
}

/** The part view of the progress: which part, how far through it, and the texts. */
export function partProgress(steps: readonly JourneyStep[], index: number) {
  const parts = journeyParts(steps);
  const current = Math.max(0, parts.findIndex((p) => index >= p.start && index <= p.end));
  const part = parts[current];
  const text = fill(copy.partOf, { n: current + 1, total: parts.length, name: part?.name ?? '' });
  const valueText = fill(copy.progressText, {
    n: current + 1,
    total: parts.length,
    name: part?.name ?? '',
    step: index + 1,
    steps: steps.length,
    stepName: steps[index]?.name ?? '',
  });
  return { parts, current, text, valueText };
}
