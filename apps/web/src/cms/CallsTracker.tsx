import { useEffect, useId, useRef, useState } from 'react';
import { fill, screenCopy } from '@griever/copy';
import { passingDateFromText } from '@griever/shared';
import type { Session } from '@griever/hooks';
import { CALL_STATUSES, CLAIM_ITEMS, newRow } from './callsStorage';
import type { CallRow, CallStatus, Calls, TrackedItem } from './callsStorage';

const copy = screenCopy('journey');

const STATUS_LABEL: Record<CallStatus, string> = {
  todo: copy.trackTodo,
  told: copy.trackTold,
  waiting: copy.trackWaiting,
  done: copy.trackDone,
};

/** The person's name and "died on June 7, 2025" (or "has died"), for the script and the letter. */
function facts(person: Session): { name: string; died: string } {
  const date = passingDateFromText(person.dateOfPassing) ? (person.dateOfPassing ?? '').trim() : '';
  return {
    name: person.personName.trim() || copy.trackNoName,
    died: date ? fill(copy.trackDied, { date }) : copy.trackDiedNoDate,
  };
}

/**
 * Under a checklist item that means "tell several companies": words to say, what to ask, and a list of names
 * with a status each. The list is the family's memory of who they told and who still owes them an answer.
 */
export function CallsTracker({
  item,
  person,
  rows,
  open,
  onToggle,
  onRows,
}: {
  item: TrackedItem;
  person: Session;
  rows: readonly CallRow[];
  open: boolean;
  onToggle: () => void;
  onRows: (rows: CallRow[]) => void;
}) {
  const id = useId();
  const lastName = useRef<HTMLInputElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const focusNewRow = useRef(false);
  // 'copied' or 'shown' (the copy failed, so the letter is on the page to select).
  const [letter, setLetter] = useState<'copied' | 'shown' | null>(null);
  const said = facts(person);
  const letterText = fill(copy.trackLetter, said);
  const done = rows.filter((row) => row.status === 'done').length;

  useEffect(() => {
    if (focusNewRow.current) {
      focusNewRow.current = false;
      lastName.current?.focus();
    }
  }, [rows.length]);

  function change(rowId: string, patch: Partial<CallRow>) {
    onRows(rows.map((row) => (row.id === rowId ? { ...row, ...patch } : row)));
  }

  async function copyLetter() {
    try {
      await navigator.clipboard.writeText(letterText);
      setLetter('copied');
    } catch {
      setLetter('shown');
    }
  }

  return (
    <div className="ml-12 flex flex-col gap-2 pb-2">
      <button type="button" className="gg-btn-tertiary min-h-[44px] self-start text-left" aria-expanded={open} aria-controls={id} onClick={onToggle}>
        {rows.length > 0 ? fill(copy.trackSummary, { done, total: rows.length }) : copy.trackOpen}
      </button>
      <div id={id} hidden={!open} className="jr-tip flex flex-col gap-3 border border-v2-field-edge bg-v2-wash p-3">
        <div className="flex flex-col gap-1">
          <p className="m-0 font-semibold">{copy.trackSayTitle}</p>
          <p className="m-0">{fill(copy.trackScript, said)}</p>
          <p className="m-0">{copy.trackAsk[item]}</p>
        </div>
        <div className="flex flex-col gap-2">
          <p className="m-0 font-semibold">{copy.trackListTitle}</p>
          <p className="gg-hint m-0">{copy.trackHint}</p>
          {rows.length > 0 ? (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {rows.map((row, index) => {
                const name = row.name.trim() || fill(copy.trackNameLabel, { n: index + 1 });
                return (
                  <li key={row.id} role="group" aria-label={name} className="m-0 flex flex-wrap items-center gap-2">
                    <input
                      ref={index === rows.length - 1 ? lastName : undefined}
                      type="text"
                      className="gg-input min-w-0 flex-[2_1_10rem]"
                      aria-label={fill(copy.trackNameLabel, { n: index + 1 })}
                      autoComplete="off"
                      value={row.name}
                      onChange={(event) => change(row.id, { name: event.target.value })}
                    />
                    <select
                      className="gg-input min-w-0 flex-[1_1_9rem]"
                      aria-label={fill(copy.trackStatusLabel, { name })}
                      value={row.status}
                      onChange={(event) => change(row.id, { status: event.target.value as CallStatus })}
                    >
                      {CALL_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {STATUS_LABEL[status]}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="gg-btn-tertiary min-h-[44px]"
                      onClick={() => {
                        onRows(rows.filter((other) => other.id !== row.id));
                        // The removed row held the focus: give it to the button that adds the next one.
                        addButton.current?.focus();
                      }}
                    >
                      {fill(copy.trackRemove, { name })}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
          <button
            ref={addButton}
            type="button"
            className="gg-btn gg-btn-secondary self-start"
            onClick={() => {
              focusNewRow.current = true;
              onRows([...rows, newRow(rows)]);
            }}
          >
            {copy.trackAdd}
          </button>
        </div>
        <div className="flex flex-col gap-2">
          <button type="button" className="gg-btn-tertiary min-h-[44px] self-start" onClick={copyLetter}>
            {copy.trackCopy}
          </button>
          <p role="status" className="gg-hint m-0">
            {letter === 'copied' ? copy.trackCopied : letter === 'shown' ? copy.trackCopyFailed : ''}
          </p>
          {letter === 'shown' ? <textarea readOnly className="gg-input" rows={8} aria-label={copy.trackLetterLabel} value={letterText} /> : null}
        </div>
      </div>
    </div>
  );
}

/** Under "Follow up on claims": the insurance and pension names that are not done yet. Nothing when all are. */
export function OpenClaims({ calls }: { calls: Calls }) {
  const open = CLAIM_ITEMS.flatMap((item) => calls[item] ?? []).filter((row) => row.status !== 'done' && row.name.trim() !== '');
  if (open.length === 0) {
    return null;
  }
  const list = open.map((row) => fill(copy.trackClaimsItem, { name: row.name.trim(), status: STATUS_LABEL[row.status] })).join(', ');
  return <p className="gg-hint m-0 ml-12 pb-2">{fill(copy.trackClaimsOpen, { list })}</p>;
}
