import { screenCopy } from '@griever/copy';

/** The Gather heading for the sheet; the CMS panel reads the same copy key. */
export const GATHER_HEADING = screenCopy('cmsChecklist').gatherHeading;
export const NO_REMINDER_LINE = "We won't remind you about this list.";

/**
 * The death-certificate card shown on "What you'll need". The title is a span by default; pass
 * `asHeading` where the card should have a heading of its own (h3 by default, `headingLevel` 2 under an h1).
 */
export function DeathCertificateCard({ asHeading = false, headingLevel = 3 }: { asHeading?: boolean; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const titleClass = 'gg-card-title text-[15px]';
  return (
    <div className="gg-card">
      <span className="gg-card-kicker">The one people get wrong</span>
      {asHeading ? (
        <Heading className={titleClass}>Certified death certificates</Heading>
      ) : (
        <span className={titleClass}>Certified death certificates</span>
      )}
      <p className="gg-card-body m-0">
        Ask the funeral home for <strong>8 to 10 certified copies</strong>. Banks, insurers and
        Social Security each keep an original — photocopies are usually refused.
      </p>
    </div>
  );
}
