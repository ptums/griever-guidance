import { CHECKLIST_PHASES, SECTION_ORDER } from '@griever/shared';
import { buildJourney, itemsForSection, journeyProgress } from './journeySteps';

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
    expect(first.text).toBe(`Step 1 of ${steps.length}: The person`);
    expect(journeyProgress(steps, steps.length - 1).percent).toBe(100);
  });
});
