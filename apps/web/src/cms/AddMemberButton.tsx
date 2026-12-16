import { useId, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { screenCopy } from '@griever/copy';
import { Lock } from '@phosphor-icons/react/Lock';

const copy = screenCopy('journey');

/**
 * "Add member": shown but not available yet (it is part of a paid plan). It uses aria-disabled, not the
 * disabled attribute, so it can still take focus and its tooltip can be read on focus. Pressing it does nothing.
 * The tooltip shows on hover and on focus; Escape hides it until the next hover or focus.
 */
export function AddMemberButton() {
  const tipId = useId();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const visible = (hovered || focused) && !dismissed;

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      setDismissed(true);
    }
  }

  return (
    <span className="relative inline-flex" onMouseEnter={() => { setHovered(true); setDismissed(false); }} onMouseLeave={() => setHovered(false)}>
      <button
        type="button"
        className="jr-runlink jr-runlink-locked gg-btn gg-btn-plain min-h-[44px] aria-disabled:cursor-not-allowed"
        aria-disabled="true"
        aria-describedby={tipId}
        onClick={(event) => event.preventDefault()}
        onFocus={() => { setFocused(true); setDismissed(false); }}
        onBlur={() => setFocused(false)}
        onKeyDown={onKeyDown}
      >
        <Lock size={16} weight="regular" aria-hidden="true" />
        {copy.addMember}
      </button>
      <span
        id={tipId}
        role="tooltip"
        hidden={!visible}
        className="jr-tip absolute right-0 top-full z-10 mt-2 w-64 border border-v2-field-edge bg-v2-wash p-3 text-sm"
      >
        {copy.addMemberTooltip}
      </span>
    </span>
  );
}
