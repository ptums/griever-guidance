import { readObituaryStep, writeObituaryStep } from './obituaryStepStorage';

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('obituaryStepStorage', () => {
  it('gives step 1 (index 0) when nothing is saved', () => {
    expect(readObituaryStep('p1', 8)).toBe(0);
  });

  it('saves and reads the step per person, under a versioned key', () => {
    writeObituaryStep('p1', 3);
    writeObituaryStep('p2', 5);
    expect(readObituaryStep('p1', 8)).toBe(3);
    expect(readObituaryStep('p2', 8)).toBe(5);
    expect(readObituaryStep('p3', 8)).toBe(0);
    expect(window.localStorage.getItem('gg.obituaryStep.v1.p1')).toBe('3');
  });

  it.each(['8', '99', '-1', '2.5', 'abc', '', '1e1'])('gives step 1 for the saved value "%s"', (raw) => {
    window.localStorage.setItem('gg.obituaryStep.v1.p1', raw);
    expect(readObituaryStep('p1', 8)).toBe(0);
  });

  it('gives step 1 when reading storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readObituaryStep('p1', 8)).toBe(0);
  });

  it('does not throw when writing storage fails', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    expect(() => writeObituaryStep('p1', 2)).not.toThrow();
  });
});
