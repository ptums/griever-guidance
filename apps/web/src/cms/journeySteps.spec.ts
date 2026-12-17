import { CHECKLIST_PHASES, SECTION_ORDER } from '@griever/shared';
import type { Session } from '@griever/hooks';
import { buildJourney, itemsForSection, journeyParts, partOf, partProgress, stepDone } from './journeySteps';

describe('buildJourney', () => {
  const steps = buildJourney();

  it('has unique keys', () => {
    expect(new Set(steps.map((s) => s.key)).size).toBe(steps.length);
  });

  it('keeps the parts in the real-world order (SECTION_ORDER), with wizard steps inside their part', () => {
    const parts = steps.flatMap((s) => (s.kind === 'section' ? [s.section] : []));
    const collapsed = parts.filter((p, i) => parts[i - 1] !== p);
    expect(collapsed).toEqual([...SECTION_ORDER]);
    expect(steps[0]).toMatchObject({ kind: 'intro', partKey: 'start' });
    expect(steps[1]).toMatchObject({ kind: 'section', section: 'person' });
  });

  it('opens every part with exactly one starter screen, as its first step', () => {
    const parts = journeyParts(steps);
    expect(steps.filter((s) => s.kind === 'intro')).toHaveLength(parts.length);
    for (const part of parts) {
      expect(steps[part.start]).toMatchObject({ kind: 'intro', partKey: part.key });
    }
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

  it('gives Their life one page per part, and never asks for the service details a second time', () => {
    const obituary = steps.flatMap((s) => (s.kind === 'section' && s.section === 'obituary' ? [s.wizardKey] : []));
    expect(obituary).toEqual(['name', 'life:personal', 'life:education', 'life:career', 'life:interests', 'family', 'survivedBy', 'precededBy', 'service', 'review']);
  });

  it('opens the service part with the first-days choices (burial or cremation), before its pages', () => {
    const choices = steps.findIndex((s) => s.key === 'check:first-days');
    expect(partOf(steps[choices])).toBe('service');
    expect(steps[choices - 1]).toMatchObject({ kind: 'intro', partKey: 'service' });
    expect(steps[choices + 1]).toMatchObject({ kind: 'section', section: 'service' });
  });

  it('a starter screen is never marked done or started', () => {
    expect(stepDone(steps[0], { personName: 'Ann', checklist: {} } as Session)).toBe('none');
  });

  it('keeps the service-planning check-off with the service part, right after its pages, not in Afterwards', () => {
    const planning = steps.findIndex((s) => s.key === 'check:planning-service');
    const lastService = steps.map((s) => s.kind === 'section' && s.section === 'service').lastIndexOf(true);
    const firstObituary = steps.findIndex((s) => s.kind === 'section' && s.section === 'obituary');
    expect(planning).toBe(lastService + 1);
    expect(planning).toBeLessThan(firstObituary);
    expect(partOf(steps[planning])).toBe('service');
  });
});

describe('stepDone', () => {
  const steps = buildJourney();
  const asPerson = (fields: object) => fields as Session;

  it('follows a check page: none, started with one tick, done with all (not applicable counts)', () => {
    const check = steps.find((s) => s.kind === 'check' && s.phase === 'right-away');
    if (check?.kind !== 'check') {
      throw new Error('no right-away check page');
    }
    expect(stepDone(check, asPerson({ personName: '', checklist: {} }))).toBe('none');
    expect(stepDone(check, asPerson({ personName: '', checklist: { [check.items[0]]: 'done' } }))).toBe('started');
    const all = Object.fromEntries(check.items.map((id, i) => [id, i === 0 ? 'not_applicable' : 'done']));
    expect(stepDone(check, asPerson({ personName: '', checklist: all }))).toBe('done');
  });

  it('follows a section page: its saved status, and the person page follows the saved name', () => {
    const person = steps.find((s) => s.kind === 'section' && s.section === 'person');
    if (person === undefined) {
      throw new Error('no person page');
    }
    expect(stepDone(person, asPerson({ personName: '' }))).toBe('none');
    expect(stepDone(person, asPerson({ personName: 'Ann' }))).toBe('done');
    const announcement = steps.find((s) => s.kind === 'section' && s.section === 'announcement');
    if (announcement === undefined) {
      throw new Error('no announcement page');
    }
    expect(stepDone(announcement, asPerson({ personName: 'Ann' }))).toBe('none');
    expect(stepDone(announcement, asPerson({ personName: 'Ann', sectionStatus: { announcement: 'in_progress' } }))).toBe('started');
    expect(stepDone(announcement, asPerson({ personName: 'Ann', sectionStatus: { announcement: 'ready' } }))).toBe('done');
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
    expect(first.valueText).toBe(`Part 1 of 5: Getting started. Step 1 of ${steps.length}: Getting started.`);
  });

  it('reaches the last part on the last step', () => {
    expect(partProgress(steps, steps.length - 1).text).toBe('Part 5 of 5: Afterwards');
  });
});
