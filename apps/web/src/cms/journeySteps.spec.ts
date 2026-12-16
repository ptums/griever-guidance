import { CHECKLIST_PHASES, SECTION_ORDER } from '@griever/shared';
import { buildJourney, itemsForSection, journeyParts, journeyProgress, partOf, partProgress } from './journeySteps';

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

describe('journeyParts', () => {
  const steps = buildJourney();
  const parts = journeyParts(steps);

  it('groups the whole journey into five parts, in order, with no gaps and no step left out', () => {
    expect(parts.map((p) => p.key)).toEqual(['start', 'telling', 'service', 'obituary', 'after']);
    expect(parts[0].start).toBe(0);
    expect(parts.at(-1)?.end).toBe(steps.length - 1);
    parts.slice(1).forEach((part, i) => {
      expect(part.start).toBe(parts[i].end + 1);
    });
  });

  it('keeps each section with its own part', () => {
    const service = parts.find((p) => p.key === 'service');
    const servicePages = steps.flatMap((s, i) => (s.kind === 'section' && s.section === 'service' ? [i] : []));
    expect(servicePages.every((i) => service && i >= service.start && i <= service.end)).toBe(true);
    expect(partOf(steps[0])).toBe('start');
  });
});

describe('partProgress', () => {
  const steps = buildJourney();

  it('names the part on the first step, and gives screen readers the step count too', () => {
    const first = partProgress(steps, 0);
    expect(first.text).toBe('Part 1 of 5: Getting started');
    expect(first.valueText).toBe(`Part 1 of 5: Getting started. Step 1 of ${steps.length}: The person.`);
  });

  it('reaches the last part on the last step', () => {
    expect(partProgress(steps, steps.length - 1).text).toBe('Part 5 of 5: Afterwards');
  });
});
