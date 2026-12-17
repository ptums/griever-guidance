import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyJournalLook } from './journalLook';

describe('applyJournalLook', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('data-look');
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('sets data-look="journal" when the journey is on', () => {
    applyJournalLook(document.documentElement, true);
    expect(document.documentElement.getAttribute('data-look')).toBe('journal');
  });

  it('sets nothing when the journey is off, and clears a stale value', () => {
    applyJournalLook(document.documentElement, false);
    expect(document.documentElement.hasAttribute('data-look')).toBe(false);
    document.documentElement.setAttribute('data-look', 'journal');
    applyJournalLook(document.documentElement, false);
    expect(document.documentElement.hasAttribute('data-look')).toBe(false);
  });

  it('follows VITE_FEATURE_JOURNEY by default', async () => {
    vi.stubEnv('VITE_FEATURE_JOURNEY', 'true');
    vi.resetModules();
    const on = await import('./journalLook');
    on.applyJournalLook(document.documentElement);
    expect(document.documentElement.getAttribute('data-look')).toBe('journal');

    document.documentElement.removeAttribute('data-look');
    vi.stubEnv('VITE_FEATURE_JOURNEY', 'false');
    vi.resetModules();
    const off = await import('./journalLook');
    off.applyJournalLook(document.documentElement);
    expect(document.documentElement.hasAttribute('data-look')).toBe(false);
  });
});
