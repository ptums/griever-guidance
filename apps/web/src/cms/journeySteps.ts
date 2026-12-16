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

/** The values the page marker uses. n is 1-based. text is the full spoken form; pageText is the short one shown. */
export function journeyProgress(steps: readonly JourneyStep[], index: number) {
  const n = index + 1;
  const total = steps.length;
  const text = fill(copy.stepOf, { n, total, name: steps[index]?.name ?? '' });
  return { n, total, text, pageText: fill(copy.pageOf, { n, total }), percent: total === 0 ? 0 : (n / total) * 100 };
}

/** A page belongs to one part of the guide: a section, or (for the check-off-only pages) the page itself. */
function partKey(step: JourneyStep): string {
  return step.kind === 'section' ? step.section : step.key;
}

/** Which part page `index` is in (1-based), how many parts there are, and the part each page belongs to. */
export function journeyParts(steps: readonly JourneyStep[], index: number) {
  const keys = steps.map(partKey);
  const distinct = [...new Set(keys)];
  return {
    part: distinct.indexOf(keys[index] ?? '') + 1,
    parts: distinct.length,
    /** The 1-based part number of every page, in page order. */
    partOfPage: keys.map((key) => distinct.indexOf(key) + 1),
  };
}

/** The small label above the page title: "Part 2 · Service" on a wizard page, "Part 1 of 8" on the others (the title already names the part). */
export function chapterLabel(steps: readonly JourneyStep[], index: number): string {
  const step = steps[index];
  const { part, parts } = journeyParts(steps, index);
  if (step?.kind === 'section' && step.wizardKey !== undefined) {
    return fill(copy.partLabel, { n: part, part: step.part });
  }
  return fill(copy.partLabelPlain, { n: part, total: parts });
}
