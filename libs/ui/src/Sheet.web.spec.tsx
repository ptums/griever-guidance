import { act, cleanup, render, screen } from '@testing-library/react';
import { Sheet } from './Sheet';

type Listener = () => void;

/** A matchMedia stub whose result can be flipped to fire a change. `legacy` has only addListener, like Safari before 14. */
function stubMatchMedia(initial: boolean, legacy = false) {
  let matches = initial;
  const listeners = new Set<Listener>();
  const add = (fn: Listener) => listeners.add(fn);
  const remove = (fn: Listener) => listeners.delete(fn);
  const query = legacy
    ? {
        get matches() {
          return matches;
        },
        addListener: add,
        removeListener: remove,
      }
    : {
        get matches() {
          return matches;
        },
        addEventListener: (_: string, fn: Listener) => add(fn),
        removeEventListener: (_: string, fn: Listener) => remove(fn),
      };
  const spy = vi.fn(() => query);
  vi.stubGlobal('matchMedia', spy);
  return {
    spy,
    listeners,
    set(next: boolean) {
      matches = next;
      listeners.forEach((fn) => fn());
    },
  };
}

function renderSheet(desktopLayout?: 'sheet' | 'centered') {
  render(
    <Sheet title="Guide" closeLabel="Close" onClose={vi.fn()} desktopLayout={desktopLayout}>
      <p>Body</p>
    </Sheet>,
  );
}
const overlay = () => screen.getByRole('dialog').parentElement as HTMLElement;

describe('Sheet.web desktopLayout (#1148)', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('is a bottom sheet without the prop, even at desktop width, and never reads the width', () => {
    const media = stubMatchMedia(true);
    renderSheet();
    expect(overlay().style.alignItems).toBe('flex-end');
    expect(media.spy).not.toHaveBeenCalled();
  });

  it('asks for min-width 48rem and follows resizes, then stops listening on close', () => {
    const media = stubMatchMedia(false);
    renderSheet('centered');
    expect(media.spy).toHaveBeenCalledWith('(min-width: 48rem)');
    expect(overlay().style.alignItems).toBe('flex-end');
    act(() => media.set(true));
    expect(overlay().style.alignItems).toBe('center');
    act(() => media.set(false));
    expect(overlay().style.alignItems).toBe('flex-end');
    cleanup();
    expect(media.listeners.size).toBe(0);
  });

  it('falls back to addListener where addEventListener is missing', () => {
    const media = stubMatchMedia(false, true);
    renderSheet('centered');
    act(() => media.set(true));
    expect(overlay().style.alignItems).toBe('center');
    cleanup();
    expect(media.listeners.size).toBe(0);
  });

  it('stays a bottom sheet where matchMedia does not exist', () => {
    vi.stubGlobal('matchMedia', undefined);
    renderSheet('centered');
    expect(overlay().style.alignItems).toBe('flex-end');
  });
});
