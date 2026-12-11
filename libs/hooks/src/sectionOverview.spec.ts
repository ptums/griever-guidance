import { describe, expect, it } from 'vitest';
import { SECTION_ORDER } from '@griever/shared';
import { computeSections, sectionStatuses } from './sectionOverview.js';

describe('computeSections', () => {
  it('marks an empty session Not started with person next', () => {
    const result = computeSections({});
    expect(result.sections.map((s) => s.status)).toEqual(
      SECTION_ORDER.map(() => 'not_started'),
    );
    expect(result.next).toBe('person');
  });

  it('moves next to announcement when person is ready', () => {
    const result = computeSections({ personName: 'Margaret Hayes' });
    expect(result.next).toBe('announcement');
  });

  it('skips sections that are not available', () => {
    const result = computeSections(
      { personName: 'Margaret Hayes' },
      ['person', 'service'],
    );
    expect(result.next).toBe('service');
  });

  it('follows SECTION_ORDER whatever the order of available', () => {
    expect(computeSections({}, ['service', 'person']).next).toBe('person');
  });

  it('treats an in-progress section as next', () => {
    const result = computeSections({
      personName: 'Margaret Hayes',
      sectionStatus: { announcement: 'in_progress' },
    });
    expect(result.next).toBe('announcement');
    expect(result.sections.find((s) => s.key === 'announcement')?.status).toBe(
      'in_progress',
    );
  });

  it('returns null when all are ready', () => {
    const sectionStatus = Object.fromEntries(
      SECTION_ORDER.map((key) => [key, 'ready' as const]),
    );
    expect(computeSections({ personName: 'Margaret Hayes', sectionStatus }).next).toBeNull();
  });

  it('returns null when no available section is left', () => {
    expect(
      computeSections({ personName: 'Margaret Hayes' }, ['person']).next,
    ).toBeNull();
  });

  it('keeps the fixed order whatever the key order', () => {
    const result = computeSections({
      personName: 'Margaret Hayes',
      sectionStatus: { thanks: 'ready', service: 'in_progress' },
    });
    expect(result.sections.map((s) => s.key)).toEqual([...SECTION_ORDER]);
  });

  it('derives person Ready from a non-blank saved name', () => {
    const result = computeSections({ personName: 'Margaret Hayes' });
    expect(result.sections.find((s) => s.key === 'person')?.status).toBe('ready');
  });

  it('derives person Not started from a blank or missing name, whatever is stored', () => {
    expect(sectionStatuses({ personName: '   ' }).person).toBeUndefined();
    expect(sectionStatuses({}).person).toBeUndefined();
    expect(
      sectionStatuses({ personName: '', sectionStatus: { person: 'in_progress' } }).person,
    ).toBeUndefined();
    // Legacy data: a stored Ready with no name is Not started, and Next points to The person.
    expect(sectionStatuses({ personName: '', sectionStatus: { person: 'ready' } }).person).toBeUndefined();
    expect(computeSections({ personName: '', sectionStatus: { person: 'ready' } }).next).toBe('person');
  });

  it('keeps person Ready from the name even when old data says in progress', () => {
    expect(
      sectionStatuses({ personName: 'Margaret', sectionStatus: { person: 'in_progress' } }).person,
    ).toBe('ready');
  });

  it('keeps the other stored statuses', () => {
    expect(sectionStatuses({ sectionStatus: { service: 'in_progress' } }).service).toBe('in_progress');
  });

  it('next never returns person once the name is saved', () => {
    expect(computeSections({ personName: 'Margaret Hayes' }).next).toBe('announcement');
    expect(
      computeSections({ personName: 'Margaret Hayes', sectionStatus: { service: 'ready' } }, ['person', 'service'])
        .next,
    ).toBeNull();
  });
});
