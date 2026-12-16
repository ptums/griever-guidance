import { screenCopy } from '@griever/copy';
import { PRODUCT_NAME } from '@griever/shared';
import { UserCircle } from '@phosphor-icons/react/UserCircle';
import { AddMemberButton } from './AddMemberButton';
import { useIsPhone } from '../lib/useIsPhone';
import { MobileMenu } from './MobileMenu';
import { LovedOnesMenu } from './LovedOnesMenu';
import type { LovedOnesMenuProps } from './LovedOnesMenu';

const journeyCopy = screenCopy('journey');

/** Journey mode (experiment): the wordmark leads home, and Loved ones, Add contributor and Account sit at the far right. */
export interface JourneyHeader {
  onHome: () => void;
  onAccount: () => void;
  /** The Loved ones menu. Left out where no menu data exists (it is then not drawn). */
  lovedOnes?: LovedOnesMenuProps;
}

/**
 * The bar across the top of the editor: the product wordmark. It is a
 * SAMPLE (issue 583). It is inline, not an <img>, so the name is real text in the page font (Nunito Sans): an
 * SVG loaded as an image cannot use the page's fonts. The mark is decorative; the text is the name.
 */
export function AppHeader({ journey }: { journey?: JourneyHeader }) {
  const phone = useIsPhone();
  const wordmark = (
    <span className="flex items-start gap-2 min-w-0">
      <svg viewBox="0 0 64 64" width={24} height={24} aria-hidden="true" focusable="false" className="h-6 w-6 shrink-0">
        <path d="M12 40a20 20 0 0 1 40 0z" style={{ fill: 'var(--color-v2-link)' }} />
        <path
          d="M6 46h52M18 54h28"
          fill="none"
          strokeWidth={4}
          strokeLinecap="round"
          style={{ stroke: 'var(--color-v2-heading)' }}
        />
      </svg>
      <span
        data-testid="wordmark-name"
        className="text-[17px] leading-6 text-[color:var(--color-v2-heading)]"
        style={{
          fontFamily: 'var(--font-v2-body)',
          fontWeight: 'var(--v2-weight-regular)',
        }}
      >
        {PRODUCT_NAME}
      </span>
    </span>
  );
  return (
    <header className={`${journey && phone ? 'relative ' : ''}flex flex-wrap items-center justify-between gap-x-4 gap-y-2 min-h-11 py-3 mb-6 border-b border-[color:var(--color-v2-divider)]`}>
      {journey ? (
        <button type="button" onClick={journey.onHome} className="gg-btn gg-btn-plain min-h-[44px] min-w-0">
          {wordmark}
        </button>
      ) : (
        wordmark
      )}
      {journey && phone ? <MobileMenu lovedOnes={journey.lovedOnes} onAccount={journey.onAccount} /> : null}
      {journey && !phone ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {journey.lovedOnes ? <LovedOnesMenu {...journey.lovedOnes} /> : null}
          <AddMemberButton />
          <button type="button" onClick={journey.onAccount} className="gg-btn gg-btn-plain min-h-[44px]">
            <UserCircle size={24} weight="regular" aria-hidden="true" />
            {journeyCopy.account}
          </button>
        </div>
      ) : null}
    </header>
  );
}
