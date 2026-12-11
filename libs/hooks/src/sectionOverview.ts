import { SECTION_ORDER } from '@griever/shared';
import type { SectionFields, SectionKey, SectionStatus } from '@griever/shared';

export type OverviewStatus = 'not_started' | 'in_progress' | 'ready';

export interface SectionOverview {
  sections: { key: SectionKey; status: OverviewStatus }[];
  next: SectionKey | null;
}

type StatusSession = Pick<SectionFields, 'sectionStatus'> & { personName?: string };

/**
 * The saved section statuses, with the person derived from the name: Ready once a
 * non-blank name is saved, else Not started. Any stored person status is ignored.
 */
export function sectionStatuses(
  session: StatusSession,
): Partial<Record<SectionKey, SectionStatus>> {
  const { person: _stored, ...others } = session.sectionStatus ?? {};
  return session.personName?.trim() ? { ...others, person: 'ready' } : others;
}

/** Status of every section in fixed order, plus the first one left to do. */
export function computeSections(
  session: StatusSession,
  available: readonly SectionKey[] = SECTION_ORDER,
): SectionOverview {
  const statuses = sectionStatuses(session);
  const sections = SECTION_ORDER.map((key) => ({
    key,
    status: statuses[key] ?? ('not_started' as const),
  }));
  const next =
    sections.find(
      (section) => available.includes(section.key) && section.status !== 'ready',
    )?.key ?? null;

  return { sections, next };
}
