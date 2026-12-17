import { createContext, useCallback, useContext, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { SectionKey, SectionStatus } from '@griever/shared';
import { screenCopy } from '@griever/copy';
import { Heading } from '@griever/ui';
import { JOURNEY_ENABLED } from '../lib/journeyFlag';
import { AppHeader } from './AppHeader';
import type { LovedOnesMenuProps } from './LovedOnesMenu';
import { SideNav, navTitle } from './SideNav';
import type { CmsNavKey } from './SideNav';

const shellCopy = screenCopy('cmsShell');

/** Journey mode: the node above the page's h1 where the journey draws its progress bar (null outside the shell). */
export const JourneyTopSlot = createContext<HTMLElement | null>(null);
export const useJourneyTopSlot = () => useContext(JourneyTopSlot);

interface Props {
  personName: string;
  section: CmsNavKey;
  onSelect: (key: CmsNavKey) => void;
  /** Called when Your people is chosen in the nav. */
  onPeople: () => void;
  /** Called instead of onSelect when the account item is chosen. */
  onAccount: () => void;
  notice?: ReactNode;
  statuses?: Partial<Record<SectionKey, SectionStatus>>;
  /** Replaces the h1 text, for item details. */
  title?: string;
  /** True when the details also sync to the account, so the save line can say they wait on the phone. */
  syncOn?: boolean;
  /** Nobody is saved yet: the save line has nothing to describe, so it is left out. */
  nobody?: boolean;
  /** A loading screen: no nav item is the current page. */
  noCurrent?: boolean;
  /** The side nav link for an item, or null for one that has no path yet (it stays a button). */
  hrefFor?: (key: CmsNavKey) => string | null;
  /** Journey mode only: the wordmark leads here (the person's journey, or the empty first step). */
  onHome?: () => void;
  /** Journey mode only: the Loved ones menu in the header. */
  lovedOnes?: LovedOnesMenuProps;
  children: ReactNode;
}

/** Two columns at every width from `md`: nav left, main right; stacked below. The shell owns the page's only h1. */
export function CmsShell({ personName, section, onSelect, onPeople, onAccount, notice, statuses, title, syncOn, nobody = false, noCurrent = false, hrefFor, onHome, lovedOnes, children }: Props) {
  const [topSlot, setTopSlot] = useState<HTMLElement | null>(null);
  const heading = useRef<HTMLElement | null>(null);
  const setHeading = useCallback((node: unknown) => {
    heading.current = node as HTMLElement | null;
    // Programmatic focus target only; not in the tab order.
    heading.current?.setAttribute('tabindex', '-1');
  }, []);

  // The menu closes on a choice, so focus moves to the heading rather than a hidden button.
  function select(key: CmsNavKey) {
    // No scroll: this runs before the move, and a jump here would be saved as the page's Back position (#852).
    heading.current?.focus({ preventScroll: true });
    if (key === 'people') {
      onPeople();
      return;
    }
    if (key === 'account') {
      onAccount();
      return;
    }
    onSelect(key);
  }

  const main = (
    <main className="flex flex-col gap-4 min-w-0 flex-1">
      {/* Journey mode: the progress bar sits above the h1. An empty slot is display:none, so it adds no gap. */}
      {JOURNEY_ENABLED ? <div ref={setTopSlot} data-testid="journey-top" className="empty:hidden" /> : null}
      <Heading level={1} headingRef={setHeading}>{title ?? navTitle(section)}</Heading>
      {nobody || JOURNEY_ENABLED || section === 'people' || section === 'account' || section === 'overview' || section === 'need' ? null : <p className="gg-hint gg-print-hide">{syncOn ? shellCopy.saveLineSynced : shellCopy.saveLine}</p>}
      {/* The notice slots are live regions that are empty most of the time. Each one as its own child of this
          flex column cost a 16px gap (three of them: 48px). One wrapper is a single child, and -mb-4 cancels its
          gap after it, so empty slots add nothing and a message (which carries its own mb-4) has 16px above and below.
          The regions stay rendered: no display:none, no hidden. */}
      <div data-testid="notice-slot" className="-mb-4 gg-print-hide">{notice}</div>
      {/* Journey mode's title tracks the person's name as it is typed; keying on it would unmount the
          field under the typist's cursor on every letter. The journey animates its own page changes. */}
      <div key={JOURNEY_ENABLED ? section : `${section}:${title ?? ''}`} className="gg-enter flex flex-col gap-4">
        {children}
      </div>
    </main>
  );

  // Journey mode (experiment): no side navigation. Account and Add member sit in the header, and one centred column holds the page.
  if (JOURNEY_ENABLED) {
    return (
      <>
        <AppHeader journey={{ onHome: onHome ?? (() => undefined), onAccount: () => select('account'), lovedOnes }} />
        <JourneyTopSlot.Provider value={topSlot}>
          <div className="mx-auto flex w-full max-w-2xl flex-col">{main}</div>
        </JourneyTopSlot.Provider>
      </>
    );
  }

  return (
    <>
    <AppHeader />
    <div className="flex flex-col gap-4 md:flex-row md:items-start md:gap-8">
      <SideNav personName={personName} section={section} onSelect={select} statuses={statuses} noCurrent={noCurrent} hrefFor={hrefFor} />
      {main}
    </div>
    </>
  );
}
