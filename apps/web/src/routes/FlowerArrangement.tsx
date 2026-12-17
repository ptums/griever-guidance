import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import { screenCopy } from '@griever/copy';
import { paths } from './paths';
import { titleForPath, useDocumentTitle } from './useDocumentTitle';

const copy = screenCopy('journey');

/**
 * Flowers, programs and music: a coming-soon page until the real one is built. One calm paragraph and a way
 * back. Focus lands on the heading so a screen reader starts there.
 */
export function FlowerArrangement() {
  const heading = useRef<HTMLHeadingElement>(null);
  const navigate = useNavigate();
  useDocumentTitle(titleForPath(paths.flowers()));
  useEffect(() => {
    heading.current?.focus();
  }, []);
  // Opened from a checklist link, Back returns to that page. Opened directly, there is nothing behind it.
  function goBack() {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate(paths.landing());
    }
  }
  return (
    <main className="mx-auto flex max-w-[480px] flex-col gap-3 px-5 pt-[52px]">
      <h1 ref={heading} tabIndex={-1} className="text-[22px]">
        {copy.flowersTitle}
      </h1>
      <p className="m-0">{copy.flowersBody}</p>
      <button type="button" className="gg-btn gg-btn-secondary gg-btn-block" onClick={goBack}>
        {copy.flowersBack}
      </button>
    </main>
  );
}
