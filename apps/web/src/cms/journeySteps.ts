import { fill, screenCopy } from '@griever/copy';
import { CHECKLIST_ITEM_SECTIONS, CHECKLIST_PHASES, SECTION_ORDER } from '@griever/shared';
import type { ChecklistFields, ChecklistItemId, ChecklistPhaseKey, SectionKey } from '@griever/shared';
import { sectionStatuses } from '@griever/hooks';
import type { Session } from '@griever/hooks';
import { navTitle } from './SideNav';
import { OBITUARY_STEPS } from './sections/ObituaryWizard';
import { SERVICE_STEPS } from './sections/ServiceSection';

const copy = screenCopy('journey');
const checklistCopy = screenCopy('cmsChecklist');

/** One page of the journey. A part is a section; the Service and Obituary parts have several pages (their wizard steps). */
export type JourneyStep =
  | {
      /** The starter screen that opens a part: what it is for, in a few short sentences and bullets. */
      kind: 'intro';
      key: string;
      partKey: JourneyPartKey;
      name: string;
    }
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
 * Check-off pages that belong with one section's part: the page follows that section's pages, whatever
 * its phase's place in the checklist. Planning the service is about the service, so it sits with it,
 * not after the obituary (where its phase falls).
 */
const CHECK_PHASE_SECTION: Partial<Record<ChecklistPhaseKey, SectionKey>> = {
  'planning-service': 'service',
};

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
      // A phase tied to a section slots in right after that section's pages; the rest go by their phase.
      const section = CHECK_PHASE_SECTION[phase.key];
      const slot = section === undefined ? { phase: i, rank: 0 } : { phase: sectionPhase(section), rank: 1.5 + SECTION_ORDER.indexOf(section) };
      slots.push({
        ...slot,
        steps: [{ kind: 'check', key: `check:${phase.key}`, phase: phase.key, name: fill(copy.stepGroupName, { phase: checklistCopy.phases[phase.key] }), items }],
      });
    }
  });
  slots.sort((a, b) => a.phase - b.phase || a.rank - b.rank);
  // Every part opens with a starter screen: what the part is for, before its first ask.
  const out: JourneyStep[] = [];
  const opened = new Set<JourneyPartKey>();
  slots.flatMap((slot) => slot.steps).forEach((step) => {
    const part = partOf(step);
    if (!opened.has(part)) {
      opened.add(part);
      out.push({ kind: 'intro', key: `intro:${part}`, partKey: part, name: PART_NAMES[part] });
    }
    out.push(step);
  });
  return out;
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
  'planning-service': 'service',
  obituary: 'obituary',
};

/** The part a step belongs to. Anything not named above falls into the last part. */
export function partOf(step: JourneyStep): JourneyPartKey {
  if (step.kind === 'intro') {
    return step.partKey;
  }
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

/** What is saved for one person, as far as done-ness needs it. */
type DoneFields = Pick<Session, 'personName'> & ChecklistFields & { sectionStatus?: Session['sectionStatus'] };

export type StepDoneState = 'done' | 'started' | 'none';

/**
 * How far one step is, from what is saved, so a returning person can see what is left without opening
 * every page. A section page follows its section (ready = done, in progress = started); a check page
 * follows its items (all ticked = done, some = started). Never from the position in the journey.
 */
export function stepDone(step: JourneyStep, person: DoneFields): StepDoneState {
  // A starter screen asks for nothing, so it is never marked.
  if (step.kind === 'intro') {
    return 'none';
  }
  if (step.kind === 'check') {
    const states = step.items.filter((id) => person.checklist?.[id] !== undefined);
    if (states.length === step.items.length) {
      return 'done';
    }
    return states.length > 0 ? 'started' : 'none';
  }
  const status = sectionStatuses(person)[step.section];
  if (status === 'ready') {
    return 'done';
  }
  return status === 'in_progress' ? 'started' : 'none';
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
