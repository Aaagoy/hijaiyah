import { describe, expect, it, vi } from "vitest";
import type { SavePhotoResult } from "./actions";
import { replacePhoto } from "./photo-flow";

/** Storage and the server action, recorded in the order they are used. */
function fakeSteps({ uploaded = true, saved = { ok: true, previous: null } as SavePhotoResult, removeFails = false } = {}) {
  const calls: string[] = [];
  return {
    calls,
    steps: {
      upload: async (path: string) => {
        calls.push(`upload ${path}`);
        return uploaded;
      },
      save: async (path: string) => {
        calls.push(`save ${path}`);
        return saved;
      },
      remove: async (path: string) => {
        calls.push(`remove ${path}`);
        if (removeFails) throw new Error("storage unavailable");
      },
    },
  };
}

describe("replacePhoto", () => {
  it("saves nothing when the upload fails", async () => {
    const { steps, calls } = fakeSteps({ uploaded: false });
    expect(await replacePhoto(steps, "u/baru.webp")).toEqual({ ok: false, message: "Gagal mengunggah foto. Coba lagi." });
    expect(calls).toEqual(["upload u/baru.webp"]);
  });

  it("removes the new file and leaves the old photo alone when saving is refused", async () => {
    const refused: SavePhotoResult = { ok: false, message: "Foto baru bisa diupload lagi pada Rabu, 9 Desember 2026 pukul 14.30 WIB." };
    const { steps, calls } = fakeSteps({ saved: refused });
    expect(await replacePhoto(steps, "u/baru.webp")).toEqual(refused);
    expect(calls).toEqual(["upload u/baru.webp", "save u/baru.webp", "remove u/baru.webp"]);
  });

  it("removes only the previous photo's file, after the new one is saved", async () => {
    const { steps, calls } = fakeSteps({ saved: { ok: true, previous: "u/lama.webp" } });
    expect(await replacePhoto(steps, "u/baru.webp")).toEqual({ ok: true, previous: "u/lama.webp" });
    expect(calls).toEqual(["upload u/baru.webp", "save u/baru.webp", "remove u/lama.webp"]);
  });

  it("removes nothing when there was no previous photo, or it is the same file", async () => {
    for (const previous of [null, "u/baru.webp"]) {
      const { steps, calls } = fakeSteps({ saved: { ok: true, previous } });
      await replacePhoto(steps, "u/baru.webp");
      expect(calls, String(previous)).toEqual(["upload u/baru.webp", "save u/baru.webp"]);
    }
  });

  it("still reports success when the old file cannot be deleted", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { steps } = fakeSteps({ saved: { ok: true, previous: "u/lama.webp" }, removeFails: true });
    expect(await replacePhoto(steps, "u/baru.webp")).toEqual({ ok: true, previous: "u/lama.webp" });
  });
});
