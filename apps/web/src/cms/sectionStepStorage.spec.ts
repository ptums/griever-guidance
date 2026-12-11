import { readStep, writeStep } from './sectionStepStorage';

const PREFIX = 'gg.obituaryStep.v2';

const KEYS = ['name', 'life', 'family', 'survivedBy', 'precededBy', 'events', 'service', 'review'];

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('sectionStepStorage', () => {
  it('gives step 1 (index 0) when nothing is saved', () => {
    expect(readStep(PREFIX, 'p1', KEYS)).toBe(0);
  });

  it('saves the step key per person under a versioned key, and reads its index', () => {
    writeStep(PREFIX, 'p1', 'survivedBy');
    writeStep(PREFIX, 'p2', 'events');
    expect(readStep(PREFIX, 'p1', KEYS)).toBe(3);
    expect(readStep(PREFIX, 'p2', KEYS)).toBe(5);
    expect(readStep(PREFIX, 'p3', KEYS)).toBe(0);
    expect(window.localStorage.getItem('gg.obituaryStep.v2.p1')).toBe('survivedBy');
  });

  it('finds the same step if the list is reordered', () => {
    writeStep(PREFIX, 'p1', 'family');
    expect(readStep(PREFIX, 'p1', ['family', 'name'])).toBe(0);
    expect(readStep(PREFIX, 'p1', ['name', 'life', 'family'])).toBe(2);
  });

  it.each(['3', 'gone', '', 'REVIEW'])('gives step 1 for the saved value "%s"', (raw) => {
    window.localStorage.setItem('gg.obituaryStep.v2.p1', raw);
    expect(readStep(PREFIX, 'p1', KEYS)).toBe(0);
  });

  it('never reads the old v1 index key', () => {
    window.localStorage.setItem('gg.obituaryStep.v1.p1', '3');
    expect(readStep(PREFIX, 'p1', KEYS)).toBe(0);
  });

  it('gives step 1 when reading storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readStep(PREFIX, 'p1', KEYS)).toBe(0);
  });

  it('does not throw when writing storage fails', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    expect(() => writeStep(PREFIX, 'p1', 'life')).not.toThrow();
  });

  it('uses the prefix it is given, so sections do not share a step', () => {
    writeStep('gg.serviceStep.v1', 'p1', 'life');
    expect(window.localStorage.getItem('gg.serviceStep.v1.p1')).toBe('life');
    expect(readStep(PREFIX, 'p1', KEYS)).toBe(0);
    expect(readStep('gg.serviceStep.v1', 'p1', KEYS)).toBe(1);
  });
});
