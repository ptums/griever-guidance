import { JOURNEY_ENABLED } from './journeyFlag';

/**
 * EXPERIMENT: the "journal" look (flat paper, ink rules, square corners). It is a data attribute on <html>,
 * set only when the journey flag is on; styles.css scopes every journal rule to it, so with the flag off
 * nothing changes. On <html> so portalled parts (the welcome Sheet) get it too.
 */
export function applyJournalLook(root: HTMLElement, enabled: boolean = JOURNEY_ENABLED): void {
  if (enabled) {
    root.setAttribute('data-look', 'journal');
  } else {
    root.removeAttribute('data-look');
  }
}
