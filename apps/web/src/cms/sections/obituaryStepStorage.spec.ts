import { clearObituaryStep, readObituaryStep, writeObituaryStep } from './obituaryStepStorage';

const KEYS = ['name', 'life', 'family', 'survivedBy', 'precededBy', 'events', 'service', 'review'];

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('obituaryStepStorage', () => {
  it('gives step 1 (index 0) when nothing is saved', () => {
    expect(readObituaryStep('p1', KEYS)).toBe(0);
  });

  it('saves the step key per person under a versioned key, and reads its index', () => {
    writeObituaryStep('p1', 'survivedBy');
    writeObituaryStep('p2', 'events');
    expect(readObituaryStep('p1', KEYS)).toBe(3);
    expect(readObituaryStep('p2', KEYS)).toBe(5);
    expect(readObituaryStep('p3', KEYS)).toBe(0);
    expect(window.localStorage.getItem('gg.obituaryStep.v2.p1')).toBe('survivedBy');
  });

  it('finds the same step if the list is reordered', () => {
    writeObituaryStep('p1', 'family');
    expect(readObituaryStep('p1', ['family', 'name'])).toBe(0);
    expect(readObituaryStep('p1', ['name', 'life', 'family'])).toBe(2);
  });

  it.each(['3', 'gone', '', 'REVIEW'])('gives step 1 for the saved value "%s"', (raw) => {
    window.localStorage.setItem('gg.obituaryStep.v2.p1', raw);
    expect(readObituaryStep('p1', KEYS)).toBe(0);
  });

  it('never reads the old v1 index key', () => {
    window.localStorage.setItem('gg.obituaryStep.v1.p1', '3');
    expect(readObituaryStep('p1', KEYS)).toBe(0);
  });

  it('gives step 1 when reading storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readObituaryStep('p1', KEYS)).toBe(0);
  });

  it('does not throw when writing storage fails', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    expect(() => writeObituaryStep('p1', 'life')).not.toThrow();
  });

  it('clears one person only, and does not throw when storage fails', () => {
    writeObituaryStep('p1', 'life');
    writeObituaryStep('p2', 'life');
    clearObituaryStep('p1');
    expect(window.localStorage.getItem('gg.obituaryStep.v2.p1')).toBeNull();
    expect(window.localStorage.getItem('gg.obituaryStep.v2.p2')).toBe('life');
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => clearObituaryStep('p2')).not.toThrow();
  });
});
