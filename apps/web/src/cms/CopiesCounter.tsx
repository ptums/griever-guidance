import { useId, useState } from 'react';
import { fill, screenCopy } from '@griever/copy';
import { COPY_KINDS, COPY_KIND_LIST, MOST_COPIES, USUAL_COPIES, copyCount, readCopies, writeCopies } from './callsStorage';
import type { Calls, CopyKind } from './callsStorage';

const copy = screenCopy('journey');

/**
 * Under "Order certified copies of the death certificate": a count of the places that need a copy, and the
 * number to say to the funeral home. A kind the family has not counted starts from its list in the calls
 * tracker. The number to ask for never goes below the checklist's own advice.
 */
export function CopiesCounter({ personId, calls, open, onToggle }: { personId: string; calls: Calls; open: boolean; onToggle: () => void }) {
  const id = useId();
  const [copies, setCopies] = useState(() => readCopies(personId));

  function countFor(kind: CopyKind): number {
    const list = COPY_KIND_LIST[kind];
    return copies[kind] ?? (list ? copyCount(calls[list]?.length) : 0);
  }
  const count = COPY_KINDS.reduce((sum, kind) => sum + countFor(kind), 0);
  const ask = Math.max(USUAL_COPIES, count);
  const counted = Object.keys(copies).length > 0;

  function change(kind: CopyKind, value: string) {
    const next = { ...copies, [kind]: copyCount(value) };
    setCopies(next);
    writeCopies(personId, next);
  }

  return (
    <div className="ml-12 flex flex-col gap-2 pb-2">
      <button type="button" className="gg-btn-tertiary min-h-[44px] self-start text-left" aria-expanded={open} aria-controls={id} onClick={onToggle}>
        {counted ? fill(copy.copiesSummary, { ask }) : copy.copiesOpen}
      </button>
      <div id={id} hidden={!open} className="jr-tip flex flex-col gap-3 border border-v2-field-edge bg-v2-wash p-3">
        <p className="m-0">{copy.copiesIntro}</p>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {COPY_KINDS.map((kind) => {
            const value = countFor(kind);
            return (
              <li key={kind} className="m-0 flex items-center justify-between gap-3">
                <label htmlFor={`${id}-${kind}`} className="min-w-0 flex-1">
                  {copy.copiesKinds[kind]}
                </label>
                <input
                  id={`${id}-${kind}`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={MOST_COPIES}
                  placeholder="0"
                  className="gg-input w-20 shrink-0"
                  // An empty box for zero, so the first digit typed is not added after a "0".
                  value={value === 0 ? '' : value}
                  onChange={(event) => change(kind, event.target.value)}
                />
              </li>
            );
          })}
        </ul>
        <p role="status" className="m-0 font-semibold">
          {fill(copy.copiesTotal, { count, ask })}
        </p>
        <p className="gg-hint m-0">
          {copy.copiesUsual} {copy.copiesHint}
        </p>
      </div>
    </div>
  );
}
