// No "@/" imports: scripts/alerts.mjs runs this file directly with Node.

export interface CountSnapshot {
  recordedAt: number;
  counts: { itemName: string; foundQty: unknown }[];
}

export interface MovementSnapshot {
  itemName: string;
  type: 'uso' | 'reposicion';
  quantity: number;
  recordedAt: number;
}

export interface ShrinkageItem {
  itemName: string;
  /** What should be there: previous count - uses + restocks registered in between. */
  expected: number;
  found: number;
  missing: number;
}

export interface ShrinkageResult {
  items: ShrinkageItem[];
  /** Supplies whose count is not a valid number (corrupted or tampered data): always worth a look. */
  invalid: string[];
}

const isValidCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;

/**
 * Pure: finds units that disappeared between two counts without a registered use ("merma no justificada").
 * Only movements made between both counts are taken into account.
 */
export function detectShrinkage(previous: CountSnapshot, current: CountSnapshot, movements: MovementSnapshot[]): ShrinkageResult {
  const between = movements.filter((m) => m.recordedAt > previous.recordedAt && m.recordedAt <= current.recordedAt);
  const items: ShrinkageItem[] = [];
  const invalid: string[] = [];

  for (const before of previous.counts) {
    if (!isValidCount(before.foundQty)) continue; // no reliable starting point
    const now = current.counts.find((c) => c.itemName === before.itemName);
    // Only a supply left out of the count means 0; a value that is there but broken (even null) is suspicious.
    const found = now ? now.foundQty : 0;
    if (!isValidCount(found)) {
      invalid.push(before.itemName);
      continue;
    }
    const used = between.filter((m) => m.itemName === before.itemName && m.type === 'uso').reduce((sum, m) => sum + m.quantity, 0);
    const added = between.filter((m) => m.itemName === before.itemName && m.type === 'reposicion').reduce((sum, m) => sum + m.quantity, 0);
    const expected = Math.max(0, before.foundQty - used) + added;
    if (found < expected) {
      items.push({ itemName: before.itemName, expected, found, missing: expected - found });
    }
  }

  return { items, invalid };
}
