import { useEffect, useId, useRef, useState } from 'react';
import { screenCopy } from '@griever/copy';
import { CaretDown } from '@phosphor-icons/react/CaretDown';

const copy = screenCopy('journey');

/** The people in the menu, and what each choice does. Journey mode (experiment). */
export interface LovedOnesMenuProps {
  people: readonly { id: string; name: string }[];
  onOpenPerson: (id: string) => void;
  /** Starts the existing add-a-person flow. Null hides the item (members cannot add people, C11). */
  onAdd: (() => void) | null;
}

/**
 * "Loved ones" in the header: a disclosure button that opens a short list of the people the user has
 * added, then a rule, then "Add loved one +". Escape closes it and returns focus to the button; a click
 * outside closes it too. It is a list of buttons, not an ARIA menu, so it needs no arrow-key handling.
 */
export function LovedOnesMenu({ people, onOpenPerson, onAdd }: LovedOnesMenuProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const root = useRef<HTMLSpanElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    function onPointerDown(event: MouseEvent) {
      if (root.current && !root.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  function choose(action: () => void) {
    setOpen(false);
    action();
  }

  return (
    <span
      ref={root}
      className="relative inline-flex"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="gg-btn gg-btn-plain min-h-[44px]"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        {copy.lovedOnes}
        <CaretDown size={16} weight="regular" aria-hidden="true" />
      </button>
      {open ? (
        <div id={panelId} role="group" aria-label={copy.lovedOnesMenuLabel} className="gg-loved-ones-panel">
          {people.length > 0 ? (
            <ul role="list" className="m-0 flex list-none flex-col p-0">
              {people.map((person) => (
                <li key={person.id} className="m-0">
                  <button type="button" className="gg-loved-ones-item" onClick={() => choose(() => onOpenPerson(person.id))}>
                    {person.name}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {onAdd ? (
            <>
              {people.length > 0 ? <hr className="gg-loved-ones-rule" /> : null}
              <button type="button" className="gg-loved-ones-item" onClick={() => choose(onAdd)}>
                {copy.addLovedOne}
              </button>
            </>
          ) : null}
        </div>
      ) : null}
    </span>
  );
}
