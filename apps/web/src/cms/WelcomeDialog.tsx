import { useEffect, useRef, useState } from 'react';
import { fill, screenCopy } from '@griever/copy';
import { Sheet } from '@griever/ui';
import type { SheetProps } from '@griever/ui';
import { JOURNEY_ENABLED } from '../lib/journeyFlag';

const copy = screenCopy('cmsWelcome');
const shell = screenCopy('cmsShell');
const checklist = screenCopy('cmsChecklist');
const journey = screenCopy('journey');

// Section names come from their own screens, so a rename flows through.
const names = {
  person: shell.navPerson,
  announcement: shell.navAnnouncement,
  service: shell.navService,
  obituary: shell.navObituary,
  thanks: shell.navThankYous,
  overview: shell.navOverview,
  sections: shell.navLandmark,
  checklist: checklist.panelTitle,
  account: shell.navAccount,
  next: journey.next,
  skip: journey.skip,
  allSteps: journey.allSteps,
};

// Step 3 is titled with the checklist panel name itself. The journey has no side list or Sections
// landmark, so its guide describes the one-page-at-a-time flow instead.
const STEPS = [
  { heading: copy.step1Heading, body: copy.step1Body, hint: null },
  { heading: fill(copy.step2Heading, names), body: fill(JOURNEY_ENABLED ? copy.step2BodyJourney : copy.step2Body, names), hint: null },
  { heading: names.checklist, body: fill(JOURNEY_ENABLED ? copy.step3BodyJourney : copy.step3Body, names), hint: fill(copy.step3Hint, names) },
];
const LAST = STEPS.length - 1;

interface Props {
  open: boolean;
  onClose: () => void;
  returnFocusRef?: SheetProps['returnFocusRef'];
}

/** A 3-step guide to the site, in a Sheet. Reopening starts at step 1. Opened once on the empty Overview and from Your account, by App (#1120). */
export function WelcomeDialog({ open, onClose, returnFocusRef }: Props) {
  if (!open) {
    return null;
  }
  return (
    <Sheet
      title={copy.title}
      closeLabel={copy.close}
      onClose={onClose}
      returnFocusRef={returnFocusRef}
      desktopLayout="centered"
    >
      <Steps onClose={onClose} />
    </Sheet>
  );
}

/** Mounted only while open, so its step resets to 1 each time. */
function Steps({ onClose }: { onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  // The first step keeps the Sheet's own focus on its title; later steps move focus to their heading.
  useEffect(() => {
    if (moved.current) {
      heading.current?.focus();
    }
  }, [index]);

  const go = (to: number) => {
    moved.current = true;
    setIndex(to);
  };
  const step = STEPS[index];

  return (
    <div className="flex flex-col gap-3">
      <h3 ref={heading} tabIndex={-1} className="m-0 text-[18px] font-semibold">
        <span className="block text-sm font-normal">{fill(copy.stepOf, { n: index + 1, total: STEPS.length })}</span>
        {step.heading}
      </h3>
      <p className="m-0">{step.body}</p>
      {step.hint ? <p className="m-0">{step.hint}</p> : null}
      <div className="flex flex-wrap gap-3">
        {index > 0 ? (
          <button type="button" className="gg-btn gg-btn-secondary" onClick={() => go(index - 1)}>
            {copy.back}
          </button>
        ) : null}
        {index < LAST ? (
          <button type="button" className="gg-btn gg-btn-primary" onClick={() => go(index + 1)}>
            {copy.next}
          </button>
        ) : (
          <button type="button" className="gg-btn gg-btn-primary" onClick={onClose}>
            {copy.done}
          </button>
        )}
      </div>
    </div>
  );
}
