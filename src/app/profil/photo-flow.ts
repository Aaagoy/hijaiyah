import type { SavePhotoResult } from "./actions";

export interface PhotoSteps {
  /** Put the file in storage; false when that failed. */
  upload(path: string): Promise<boolean>;
  /** Make it the saved photo and the avatar (the savePhoto server action, which applies the 7-day limit). */
  save(path: string): Promise<SavePhotoResult>;
  /** Delete a file from storage. */
  remove(path: string): Promise<void>;
}

/**
 * Replace the saved photo with a new upload, in an order that never loses the current photo: the old
 * file is deleted only once the new photo is saved, and an upload the server refuses removes its own file.
 */
export async function replacePhoto(steps: PhotoSteps, path: string): Promise<SavePhotoResult> {
  if (!(await steps.upload(path))) return { ok: false, message: "Gagal mengunggah foto. Coba lagi." };
  const saved = await steps.save(path);
  if (!saved.ok) {
    await removeQuietly(steps, path);
    return saved;
  }
  if (saved.previous && saved.previous !== path) await removeQuietly(steps, saved.previous);
  return saved;
}

/** The photo itself is already fine at this point; at worst an unused file stays in storage. */
async function removeQuietly(steps: PhotoSteps, path: string) {
  try {
    await steps.remove(path);
  } catch (e) {
    console.error("removing an avatar file failed:", e instanceof Error ? e.message : String(e));
  }
}
