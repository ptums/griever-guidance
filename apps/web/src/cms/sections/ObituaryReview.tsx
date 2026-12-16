import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { screenCopy } from '@griever/copy';
import { FLOW_DETAIL_MAX_LENGTH } from '@griever/shared';
import type { SectionKey } from '@griever/shared';
import { MarkReady } from './MarkReady';

const copy = screenCopy('cmsObituary');
const draftCopy = screenCopy('obituaryDraft');

/** Sets the height from the content. Does nothing while the box is not rendered, and keeps the page where it was. */
function fitTextHeight(el: HTMLTextAreaElement) {
  // Hidden or not printed: both sizes are 0, and a height of 0px would stay when it shows again.
  if (el.clientHeight === 0 && el.scrollHeight === 0) {
    return;
  }
  const scrollX = window.scrollX;
  const scrollY = window.scrollY;
  el.style.height = 'auto';
  const border = el.offsetHeight - el.clientHeight;
  el.style.height = `${el.scrollHeight + border}px`;
  // Collapsing the box for a moment can move the page; put it back.
  if (window.scrollY !== scrollY) {
    window.scrollTo(scrollX, scrollY);
  }
}

interface Props {
  /** Printed as the heading above the obituary. */
  personName?: string;
  /** The obituary built from the saved details. Shown until the family edits the text. */
  draft: string;
  /** The family's own text, or undefined while the draft is shown. */
  text: string | undefined;
  memorial: string;
  ready: boolean;
  /** Gets only the field that changed. Undefined text means: use the details again. */
  onChange: (patch: { obituaryText?: string; obituaryMemorial?: string }) => void;
  onReadyChange: (ready: boolean) => void;
  nextSection?: SectionKey | null;
  onNext?: () => void;
  /** Room below the text for actions such as Download PDF and Print. */
  actions?: ReactNode;
}

/** The last obituary step: the whole draft to read and change, the memorial, and the ready toggle. Its headings sit below the Review h2. */
export function ObituaryReview({ personName, draft, text, memorial, ready, onChange, onReadyChange, nextSection, onNext, actions }: Props) {
  const id = useId();
  const textRef = useRef<HTMLTextAreaElement>(null);
  const memorialRef = useRef<HTMLTextAreaElement>(null);
  const focusMemorial = useRef(false);
  const focusText = useRef(false);
  // The edited text removed by the last reset, kept so Undo can restore it.
  const resetText = useRef('');
  const [showResetUndo, setShowResetUndo] = useState(false);
  const memorialBlank = memorial.trim() === '';
  // On whenever a memorial is saved (also one synced from another member), or when the user switched it on and has not typed yet.
  const [switchedOn, setSwitchedOn] = useState(false);
  const memorialOn = !memorialBlank || switchedOn;
  // The text removed by the last switch-off, kept so Undo can restore it.
  const removedMemorial = useRef('');
  const [showUndo, setShowUndo] = useState(false);
  const shownText = text ?? draft;
  // Grow the box to its content so it never shows an inner scrollbar. rows={10} is the minimum:
  // the height is reset first, so scrollHeight is never below ten rows.
  useLayoutEffect(() => {
    if (textRef.current) {
      fitTextHeight(textRef.current);
    }
  }, [shownText]);
  // A new width wraps the text differently, and a web font changes its metrics once loaded.
  useEffect(() => {
    const box = textRef.current;
    if (!box) {
      return undefined;
    }
    let lastWidth = box.clientWidth;
    let stopped = false;
    const observer =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(() => {
            // Setting the height also resizes the box; only a width change needs a refit.
            if (box.clientWidth !== lastWidth) {
              lastWidth = box.clientWidth;
              fitTextHeight(box);
            }
          });
    observer?.observe(box);
    void document.fonts?.ready.then(() => {
      if (!stopped) {
        fitTextHeight(box);
      }
    });
    return () => {
      stopped = true;
      observer?.disconnect();
    };
  }, []);
  // Relies on onChange updating state synchronously (useSessions updateSection).
  useEffect(() => {
    if (focusMemorial.current) {
      memorialRef.current?.focus();
    }
    focusMemorial.current = false;
    if (focusText.current) {
      textRef.current?.focus();
    }
    focusText.current = false;
  });
  const edited = text !== undefined;

  return (
    <div className="flex flex-col gap-6">
      <p className="m-0 gg-print-hide">{copy.reviewIntro}</p>
      <div className="gg-field gg-print-hide">
        <label htmlFor={`${id}-text`}>{copy.textLabel}</label>
        <p id={`${id}-text-hint`}>{edited ? copy.textHintEdited : copy.textHint}</p>
        <textarea
          id={`${id}-text`}
          ref={textRef}
          aria-describedby={`${id}-text-hint`}
          className="gg-input resize-none overflow-y-hidden"
          rows={10}
          value={shownText}
          onChange={(e) => onChange({ obituaryText: e.target.value })}
        />
        {edited && (
          <button
            type="button"
            className="gg-btn gg-btn-tertiary"
            onClick={() => {
              resetText.current = text ?? '';
              setShowResetUndo(true);
              // The button goes away on reset; focus moves after the re-render.
              focusText.current = true;
              onChange({ obituaryText: undefined });
            }}
          >
            {copy.useDetails}
          </button>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <span role="status">{showResetUndo && !edited ? copy.textReset : ''}</span>
          {showResetUndo && !edited && (
            <button
              type="button"
              className="gg-btn gg-btn-secondary"
              onClick={() => {
                setShowResetUndo(false);
                focusText.current = true;
                onChange({ obituaryText: resetText.current });
              }}
            >
              {copy.undoTextReset}
            </button>
          )}
        </div>
      </div>
      {actions}
      <div className="flex flex-col gap-3 gg-print-hide">
        <h3 id={`${id}-memorial-heading`} className="m-0">{copy.memorialHeading}</h3>
        <button
          type="button"
          role="switch"
          aria-checked={memorialOn}
          className="flex min-h-11 items-center gap-3 self-start text-left"
          onClick={() => {
            if (memorialOn) {
              // Off: the memorial is left out. Focus stays on this switch.
              removedMemorial.current = memorial;
              setShowUndo(removedMemorial.current.trim() !== '');
              setSwitchedOn(false);
              onChange({ obituaryMemorial: '' });
              return;
            }
            setShowUndo(false);
            setSwitchedOn(true);
            focusMemorial.current = true;
            if (memorialBlank) {
              onChange({ obituaryMemorial: draftCopy.memorial });
            }
          }}
        >
          <span aria-hidden="true" className={`gg-switch ${memorialOn ? 'gg-switch-on' : ''}`}>
            <span />
          </span>
          {copy.addMemorial}
        </button>
        <div className="flex flex-wrap items-center gap-3">
          <span role="status">{showUndo ? copy.memorialRemoved : ''}</span>
          {showUndo && (
            <button
              type="button"
              className="gg-btn gg-btn-secondary"
              onClick={() => {
                setShowUndo(false);
                setSwitchedOn(true);
                focusMemorial.current = true;
                onChange({ obituaryMemorial: removedMemorial.current });
              }}
            >
              {copy.undoMemorialRemoved}
            </button>
          )}
        </div>
        {memorialOn && (
          <div className="gg-field">
            <label htmlFor={`${id}-memorial`}>{copy.memorialLabel}</label>
            <p id={`${id}-memorial-hint`}>{copy.memorialHint}</p>
            <textarea
              id={`${id}-memorial`}
              ref={memorialRef}
              aria-describedby={`${id}-memorial-hint`}
              className="gg-input"
              rows={4}
              maxLength={FLOW_DETAIL_MAX_LENGTH.obituaryMemorial}
              value={memorial}
              onChange={(e) => {
                // Keep the box open while it is cleared; only the switch closes it.
                setSwitchedOn(true);
                onChange({ obituaryMemorial: e.target.value.trim() === '' ? '' : e.target.value });
              }}
            />
          </div>
        )}
      </div>
      {/* Print only: a textarea does not print its whole content, so the text is repeated as plain paragraphs. */}
      <div className="gg-print-only" data-testid="obituary-print">
        {personName !== undefined && personName.trim() !== '' && <h2>{personName.trim()}</h2>}
        <p>{text ?? draft}</p>
        {memorialOn && memorial.trim() !== '' && <p>{memorial}</p>}
      </div>
      <div className="gg-print-hide">
        <MarkReady
          ready={ready}
          onChange={onReadyChange}
          nextSection={nextSection}
          onNext={onNext}
          phoneNudge="obituary"
          nudgeHeadingLevel={3}
        />
      </div>
    </div>
  );
}
