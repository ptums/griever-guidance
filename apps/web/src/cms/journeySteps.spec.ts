import { CHECKLIST_PHASES, SECTION_ORDER } from '@griever/shared';
import { buildJourney, chapterLabel, journeyParts, itemsForSection, journeyProgress } from './journeySteps';

describe('buildJourney', () => {
  const steps = buildJourney();

  it('has unique keys', () => {
    expect(new Set(steps.map((s) => s.key)).size).toBe(steps.length);
  });

  it('keeps the parts in the real-world order (SECTION_ORDER), with wizard steps inside their part', () => {
    const parts = steps.flatMap((s) => (s.kind === 'section' ? [s.section] : []));
    const collapsed = parts.filter((p, i) => parts[i - 1] !== p);
    expect(collapsed).toEqual([...SECTION_ORDER]);
    expect(steps[0]).toMatchObject({ kind: 'section', section: 'person' });
  });

  it('marks exactly one last page per part', () => {
    for (const section of SECTION_ORDER) {
      const pages = steps.filter((s) => s.kind === 'section' && s.section === section);
      expect(pages.filter((s) => s.kind === 'section' && s.lastOfPart)).toHaveLength(1);
      expect(pages.at(-1)).toMatchObject({ lastOfPart: true });
    }
  });

  it('turns the Service and Obituary wizard steps into journey steps', () => {
    expect(steps.filter((s) => s.kind === 'section' && s.section === 'service').length).toBeGreaterThan(1);
    expect(steps.filter((s) => s.kind === 'section' && s.section === 'obituary').length).toBeGreaterThan(1);
  });

  it('shows every checklist item exactly once: in its part, or on a check-off page', () => {
    const shown = [
      ...SECTION_ORDER.flatMap((section) => itemsForSection(section)),
      ...steps.flatMap((s) => (s.kind === 'check' ? s.items : [])),
    ];
    const all = CHECKLIST_PHASES.flatMap((phase) => [...phase.itemIds]);
    expect([...shown].sort()).toEqual([...all].sort());
  });

  it('keeps a check-off page in its phase position: right-away items come before Service', () => {
    const rightAway = steps.findIndex((s) => s.key === 'check:right-away');
    const service = steps.findIndex((s) => s.key.startsWith('service'));
    expect(rightAway).toBeGreaterThan(0);
    expect(rightAway).toBeLessThan(service);
  });
});

describe('journeyProgress', () => {
  const steps = buildJourney();

  it('counts from 1 and reaches 100 percent on the last step', () => {
    const first = journeyProgress(steps, 0);
    expect(first.n).toBe(1);
    expect(first.total).toBe(steps.length);
    expect(first.pageText).toBe(`Page 1 of ${steps.length}`);
    expect(first.text).toBe(`Page 1 of ${steps.length}: The person`);
    expect(journeyProgress(steps, steps.length - 1).percent).toBe(100);
  });
});

describe('journeyParts and chapterLabel', () => {
  const steps = buildJourney();

  it('numbers parts from 1, in page order, and counts each part once', () => {
    const { parts, partOfPage } = journeyParts(steps, 0);
    expect(partOfPage[0]).toBe(1);
    expect(partOfPage.at(-1)).toBe(parts);
    expect([...partOfPage].sort((a, b) => a - b)).toEqual(partOfPage);
    expect(new Set(partOfPage).size).toBe(parts);
  });

  it('names the part on a wizard page and gives "n of total" on the others', () => {
    const wizard = steps.findIndex((s) => s.key === 'service:visitation');
    expect(chapterLabel(steps, wizard)).toMatch(/^Part \d+ · Service$/);
    expect(chapterLabel(steps, 0)).toBe(`Part 1 of ${journeyParts(steps, 0).parts}`);
  });
});
