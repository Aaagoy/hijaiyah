import { parseGuestStars, type GuestStars } from "./progress";

/**
 * Kept in sessionStorage: it belongs to this browser tab and is gone when the tab or browser is
 * closed, as the project owner asked. Navigating within the tab (including to Google and back) keeps it.
 */
export const GUEST_STORAGE_KEY = "bacaiqra:coba";

export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export interface GuestStore {
  /** The stored text: a stable value for useSyncExternalStore. */
  snapshot(): string | null;
  read(): GuestStars;
  write(stars: GuestStars): void;
  clear(): void;
  subscribe(listener: () => void): () => void;
}

/**
 * Guest progress in browser storage. If the browser refuses to store it (private mode, full disk),
 * it is kept in memory instead, so the open page still works.
 */
export function createGuestStore(storage: () => StorageLike | null): GuestStore {
  const listeners = new Set<() => void>();
  let memory: string | null = null;
  let inMemory = false;
  const notify = () => listeners.forEach((l) => l());

  const snapshot = () => {
    if (inMemory) return memory;
    try {
      return storage()?.getItem(GUEST_STORAGE_KEY) ?? null;
    } catch {
      return null;
    }
  };

  return {
    snapshot,
    read: () => parseGuestStars(snapshot()),
    write(stars) {
      const text = JSON.stringify(stars);
      try {
        const target = storage();
        if (!target) throw new Error("no storage");
        target.setItem(GUEST_STORAGE_KEY, text);
      } catch {
        inMemory = true;
        memory = text;
      }
      notify();
    },
    clear() {
      memory = null;
      try {
        storage()?.removeItem(GUEST_STORAGE_KEY);
      } catch {
        // Nothing stored there.
      }
      notify();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
