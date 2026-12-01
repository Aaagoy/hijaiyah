export type OAuthFailure = "batal" | "gagal";

/** How a Google login that came back without a session ended ("access_denied" = the user declined). */
export function oauthFailure(error: string | null): OAuthFailure {
  return error === "access_denied" ? "batal" : "gagal";
}

/** The notice on /masuk for the `?google=` and `?konfirmasi=` values set by the auth routes. */
export function loginNotice({ konfirmasi, google }: { konfirmasi: string | null; google: string | null }): string | null {
  if (google === "batal") return "Login Google dibatalkan.";
  if (google === "gagal") return "Login Google gagal. Coba lagi.";
  if (konfirmasi === "gagal") return "Tautan konfirmasi tidak valid atau sudah kedaluwarsa.";
  return null;
}
