import { describe, expect, it, vi } from "vitest";
import { GUEST_STORAGE_KEY, createGuestStore, type StorageLike } from "./store";

const ITEM = "0b6f3a52-1d3e-4c55-9f0a-0a1b2c3d4e01";

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

describe("createGuestStore", () => {
  it("keeps progress in the browser storage it is given", () => {
    const storage = memoryStorage();
    const store = createGuestStore(() => storage);
    store.write({ [ITEM]: 2 });
    expect(store.read()).toEqual({ [ITEM]: 2 });
    expect(JSON.parse(storage.data.get(GUEST_STORAGE_KEY)!)).toEqual({ [ITEM]: 2 });
  });

  it("tells subscribers about every change until they unsubscribe", () => {
    const store = createGuestStore(() => memoryStorage());
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    store.write({ [ITEM]: 1 });
    store.clear();
    unsubscribe();
    store.write({ [ITEM]: 3 });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("forgets the progress when cleared", () => {
    const storage = memoryStorage();
    const store = createGuestStore(() => storage);
    store.write({ [ITEM]: 3 });
    store.clear();
    expect(store.read()).toEqual({});
    expect(storage.data.has(GUEST_STORAGE_KEY)).toBe(false);
  });

  it("still keeps progress for the open page when the browser refuses to store it", () => {
    const store = createGuestStore(() => ({
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => {},
    }));
    store.write({ [ITEM]: 2 });
    expect(store.read()).toEqual({ [ITEM]: 2 });
  });

  it("has no progress where there is no browser storage (the server)", () => {
    expect(createGuestStore(() => null).read()).toEqual({});
    expect(createGuestStore(() => null).snapshot()).toBeNull();
  });
});
