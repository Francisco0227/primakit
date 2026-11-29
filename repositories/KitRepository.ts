import type { Kit, KitItem } from '@/types';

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
}
