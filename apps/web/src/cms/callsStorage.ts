import type { ChecklistItemId } from '@griever/shared';

/**
 * The calls tracker's saved lists. Some checklist items mean "tell several companies": each of those gets a
 * list of names, and each name has a status. Names and statuses only, never an account number. The lists
 * stay in this browser (localStorage), one entry per person; they are not sent to the server.
 */
export const TRACKED_ITEMS = [
  'notify-community',
  'notify-banks',
  'life-insurance-claims',
  'pension-retirement',
  'utilities-housing',
  'cancel-subscriptions',
  'online-accounts',
] as const satisfies readonly ChecklistItemId[];
export type TrackedItem = (typeof TRACKED_ITEMS)[number];

/** The items whose open names "Follow up on claims" lists again. */
export const CLAIM_ITEMS = ['life-insurance-claims', 'pension-retirement'] as const satisfies readonly TrackedItem[];

export const CALL_STATUSES = ['todo', 'told', 'waiting', 'done'] as const;
export type CallStatus = (typeof CALL_STATUSES)[number];

export interface CallRow {
  /** Stable for the life of the row, so React keeps the same input while the family types. */
  id: string;
  name: string;
  status: CallStatus;
}

export type Calls = Partial<Record<TrackedItem, CallRow[]>>;

const key = (personId: string) => `gg.calls.v1.${personId}`;

export function isTracked(id: ChecklistItemId): id is TrackedItem {
  return (TRACKED_ITEMS as readonly string[]).includes(id);
}

function isRow(value: unknown): value is CallRow {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const row = value as Record<string, unknown>;
  return typeof row.id === 'string' && typeof row.name === 'string' && (CALL_STATUSES as readonly unknown[]).includes(row.status);
}

/** The saved lists for one person. Anything unreadable or of the wrong shape is dropped, never thrown. */
export function readCalls(personId: string): Calls {
  const calls: Calls = {};
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(key(personId)) ?? '{}');
    if (typeof saved !== 'object' || saved === null) {
      return calls;
    }
    for (const item of TRACKED_ITEMS) {
      const rows = (saved as Record<string, unknown>)[item];
      if (Array.isArray(rows)) {
        calls[item] = rows.filter(isRow);
      }
    }
  } catch {
    // Storage is off or the entry is not JSON: start with empty lists.
  }
  return calls;
}

export function writeCalls(personId: string, calls: Calls): void {
  try {
    window.localStorage.setItem(key(personId), JSON.stringify(calls));
  } catch {
    // Storage is off or full: the list still works until the page closes.
  }
}

/** A new empty row, with an id no row in the list has. */
export function newRow(rows: readonly CallRow[]): CallRow {
  const highest = rows.reduce((max, row) => Math.max(max, Number(row.id) || 0), 0);
  return { id: String(highest + 1), name: '', status: 'todo' };
}
