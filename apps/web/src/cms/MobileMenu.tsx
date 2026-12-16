import { useEffect, useId, useRef, useState } from 'react';
import { screenCopy } from '@griever/copy';
import { List } from '@phosphor-icons/react/List';
import { UserCircle } from '@phosphor-icons/react/UserCircle';
import type { LovedOnesMenuProps } from './LovedOnesMenu';

const copy = screenCopy('journey');

/**
 * Phone widths, journey mode (experiment): one "Menu" disclosure that holds Loved ones, Add contributor and
 * Account. It is a disclosure, not a modal, so focus is not trapped. Escape closes it and returns focus to the
 * button; a click outside closes it; choosing a person or Account closes it.
 */
export function MobileMenu({ lovedOnes, onAccount }: { lovedOnes?: LovedOnesMenuProps; onAccount: () => void }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);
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

  const people = lovedOnes?.people ?? [];
  const onAdd = lovedOnes?.onAdd ?? null;
  const showLovedOnes = Boolean(lovedOnes) && (people.length > 0 || onAdd !== null);

  return (
    <div
      ref={root}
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
        <List size={24} weight="regular" aria-hidden="true" />
        {copy.menu}
      </button>
      {open ? (
        <div id={panelId} role="group" aria-label={copy.menuLabel} className="gg-mobile-menu-panel">
          {showLovedOnes && lovedOnes ? (
            <>
              <p className="gg-mobile-menu-heading">{copy.lovedOnes}</p>
              {people.length > 0 ? (
                <ul role="list" className="m-0 flex list-none flex-col p-0">
                  {people.map((person) => (
                    <li key={person.id} className="m-0">
                      <button type="button" className="gg-loved-ones-item" onClick={() => choose(() => lovedOnes.onOpenPerson(person.id))}>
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
              <hr className="gg-loved-ones-rule" />
            </>
          ) : null}
          <ContributorItem />
          <button type="button" className="gg-loved-ones-item" onClick={() => choose(onAccount)}>
            <span className="inline-flex items-center gap-2">
              <UserCircle size={24} weight="regular" aria-hidden="true" />
              {copy.account}
            </span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** "Add contributor" is not available yet. The paid-plan note is shown as text because touch has no hover. */
function ContributorItem() {
  const noteId = useId();
  return (
    <div>
      <button
        type="button"
        className="gg-loved-ones-item aria-disabled:cursor-not-allowed"
        aria-disabled="true"
        aria-describedby={noteId}
        onClick={(event) => event.preventDefault()}
        style={{ color: 'var(--j-quiet)' }}
      >
        {copy.addMember}
      </button>
      <p id={noteId} className="gg-mobile-menu-note">
        {copy.addMemberTooltip}
      </p>
    </div>
  );
}
