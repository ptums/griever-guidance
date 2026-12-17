import type { Session } from '@griever/hooks';
import { buildJourney } from './journeySteps';
import type { Sitting } from './sittingPlan';
import { PAGES_PER_SITTING, PAGES_WHEN_FEW_TICKS, TICKS_PER_SITTING, buildSitting, localDay, readHandled, readPlan, writeHandled, writePlan } from './sittingPlan';

const steps = buildJourney();
const asPerson = (fields: object) => fields as Session;
const fresh = asPerson({ id: 'p1', personName: '', checklist: {} });
/** The pages that ask for something: the sitting's pages without the starter screens. */
const asks = (sitting: Sitting) => sitting.pages.filter((page) => page.kind === 'section');

beforeEach(() => {
  window.localStorage.clear();
});

describe('buildSitting', () => {
  it('starts a fresh person with the first pages and the first quick ticks, in journey order', () => {
    const sitting = buildSitting(steps, fresh, []);
    expect(asks(sitting)).toHaveLength(PAGES_PER_SITTING);
    // Each part not seen before opens with its starter screen, also when the part begins mid-visit.
    expect(sitting.pages.map((page) => page.key)).toEqual(['intro:start', 'person', 'intro:telling', 'announcement']);
    expect(sitting.ticks).toHaveLength(TICKS_PER_SITTING);
    // The first ticks are the urgent right-away items no section covers.
    expect(sitting.ticks[0]).toBe('pronouncement');
  });

  it('shows a part\'s starter screen once: pressed Next on, it never comes back', () => {
    const again = buildSitting(steps, fresh, ['intro:start']);
    expect(again.pages.map((page) => page.key)).toEqual(['person', 'intro:telling', 'announcement']);
  });

  it('never offers a page taken care of, a ready section, or a ticked item again', () => {
    const personPage = steps.find((s) => s.kind === 'section' && s.section === 'person');
    const handledFirst = buildSitting(steps, fresh, [personPage?.key ?? '']);
    expect(asks(handledFirst)[0]).toMatchObject({ section: 'announcement' });
    // No page of Getting started is left, so its starter screen has nothing to open.
    expect(handledFirst.pages.map((page) => page.key)).not.toContain('intro:start');
    const ready = buildSitting(steps, asPerson({ id: 'p1', personName: 'Ann', checklist: {} }), []);
    expect(asks(ready)[0]).toMatchObject({ section: 'announcement' });
    const ticked = buildSitting(steps, asPerson({ id: 'p1', personName: '', checklist: { pronouncement: 'done' } }), []);
    expect(ticked.ticks[0]).not.toBe('pronouncement');
  });

  it('leans on pages when few ticks are left, and runs out to empty when everything is done', () => {
    const allTicked = Object.fromEntries(steps.flatMap((s) => (s.kind === 'check' ? s.items.map((id) => [id, 'done'] as const) : [])));
    const noTicks = buildSitting(steps, asPerson({ id: 'p1', personName: '', checklist: allTicked }), []);
    expect(asks(noTicks)).toHaveLength(PAGES_WHEN_FEW_TICKS);
    expect(noTicks.ticks).toHaveLength(0);
    const everyPage = steps.flatMap((s) => (s.kind === 'section' ? [s.key] : []));
    const done = buildSitting(steps, asPerson({ id: 'p1', personName: '', checklist: allTicked }), everyPage);
    expect(done.pages).toHaveLength(0);
    expect(done.ticks).toHaveLength(0);
  });
});

describe('handled storage', () => {
  it('keeps the taken-care-of pages per person, without doubles, and survives junk', () => {
    expect(readHandled('p1')).toEqual([]);
    writeHandled('p1', 'a');
    writeHandled('p1', 'a');
    writeHandled('p1', 'b');
    expect(readHandled('p1')).toEqual(['a', 'b']);
    expect(readHandled('p2')).toEqual([]);
    window.localStorage.setItem('gg.sittingHandled.v1.p3', 'not json');
    expect(readHandled('p3')).toEqual([]);
  });
});

describe('plan storage', () => {
  it('keeps today\'s plan with its place, and drops another day\'s plan or unknown keys', () => {
    const sitting = buildSitting(steps, fresh, []);
    writePlan('p1', '2026-12-16', sitting, 1);
    const saved = readPlan('p1', steps, '2026-12-16');
    expect(saved?.index).toBe(1);
    expect(saved?.sitting.pages.map((p) => p.key)).toEqual(sitting.pages.map((p) => p.key));
    expect(readPlan('p1', steps, '2026-12-17')).toBeNull();
    window.localStorage.setItem('gg.sittingPlan.v2.p2', JSON.stringify({ day: '2026-12-16', pageKeys: ['gone'], ticks: [], index: 0 }));
    expect(readPlan('p2', steps, '2026-12-16')).toBeNull();
  });
});

describe('localDay', () => {
  it('is the device\'s own date', () => {
    expect(localDay(new Date(2026, 11, 16, 23, 59))).toBe('2026-12-16');
    expect(localDay(new Date(2026, 0, 2, 0, 0))).toBe('2026-01-02');
  });
});
