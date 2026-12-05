"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { ItemSave } from "@/lib/practice/resume";
import { guestItemSave, parseGuestStars, recordGuestItem, type GuestStars } from "./progress";
import { createGuestStore } from "./store";

function sessionStore() {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null; // Storage blocked by the browser's settings.
  }
}

/** The guest progress of this browser tab ("Coba tanpa akun"). */
export const guestStore = createGuestStore(sessionStore);

/** The guest's progress; null until the page is hydrated, because the server cannot see the tab's storage. */
export function useGuestStars(): GuestStars | null {
  const raw = useSyncExternalStore<string | null | undefined>(guestStore.subscribe, guestStore.snapshot, () => undefined);
  return useMemo(() => (raw === undefined ? null : parseGuestStars(raw)), [raw]);
}

/** Save an item a guest read correctly in the exam: the guest's counterpart of saveItemResult. */
export async function saveGuestItem(itemId: string, stars: number, sublevelItemIds: string[]): Promise<ItemSave> {
  const before = guestStore.read();
  const after = recordGuestItem(before, itemId, stars);
  guestStore.write(after);
  return guestItemSave(before, after, itemId, sublevelItemIds);
}
