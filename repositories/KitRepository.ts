import type { Kit, KitItem } from '@/types';
import type { ShrinkageItem } from '@/utils/detectShrinkage';

/** A kit as stored in /kits. */
export interface KitDoc {
  id: string;
  name: string;
  location: string;
  active: boolean;
}

/** One supply of a kit as stored in /kitItems. */
export interface KitItemDoc {
  kitId: string;
  itemId: string;
  itemName: string;
  expectedQty: number;
  minQty: number;
}

/** What was found for one supply during a count. */
export interface CheckCount {
  itemId: string;
  itemName: string;
  foundQty: number;
  expiredOrDamaged: boolean;
}

/** A confirmed count as stored in /inventoryChecks. */
export interface InventoryCheckDoc {
  kitId: string;
  userName: string;
  counts: CheckCount[];
  createdAt: Date;
}

/** Who is writing a record. The server checks both values against the signed-in user. */
export interface Author {
  uid: string;
  name: string;
}

export interface NewMovement {
  kitId: string;
  itemName: string;
  type: 'uso' | 'reposicion';
  quantity: number;
  frap?: string;
  expiry?: string;
  note?: string;
}

export interface NewCheck {
  kitId: string;
  counts: CheckCount[];
  note?: string;
}

export interface NewReport {
  kitId: string;
  type: string;
  description: string;
}

/** One of the user's own records, for Mi historial. */
export interface HistoryRecord {
  id: string;
  type: 'uso' | 'reposicion' | 'conteo' | 'reporte';
  kitId: string;
  itemName?: string;
  quantity?: number;
  /** When it happened on the phone (ms). */
  recordedAt: number;
  /** Still in the phone's outbox. */
  pending?: boolean;
}

/** A shrinkage alert written by scripts/alerts.mjs. Only the admin can read them. */
export interface AdminAlert {
  id: string;
  kitId: string;
  kitName: string;
  countedBy: string;
  recordedAt: number;
  items: ShrinkageItem[];
  invalid: string[];
}

/**
 * Everything the screens need from the data layer. Screens only know this interface,
 * so the same screens work with Firestore (real app) or with memory (tests).
 */
export interface KitRepository {
  listKits(): Promise<Kit[]>;
  getKit(kitId: string): Promise<{ kit: Kit; items: KitItem[] } | undefined>;
  saveMovement(movement: NewMovement, author: Author): Promise<void>;
  saveCheck(check: NewCheck, author: Author): Promise<void>;
  saveReport(report: NewReport, author: Author): Promise<void>;
  /** The user's own uses, restocks and counts, newest first. */
  listMyHistory(uid: string): Promise<HistoryRecord[]>;
  /** Shrinkage alerts, newest first (admin only: the rules deny everyone else). */
  listAlerts(): Promise<AdminAlert[]>;
}
