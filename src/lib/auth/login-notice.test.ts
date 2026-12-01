import { describe, expect, it } from "vitest";
import { loginNotice, oauthFailure } from "./login-notice";

describe("oauthFailure", () => {
  it("treats a declined Google screen as cancelled", () => {
    expect(oauthFailure("access_denied")).toBe("batal");
  });
  it("treats any other or missing error as failed", () => {
    expect(oauthFailure("server_error")).toBe("gagal");
    expect(oauthFailure(null)).toBe("gagal");
  });
});

describe("loginNotice", () => {
  it("explains a cancelled Google login", () => {
    expect(loginNotice({ konfirmasi: null, google: "batal" })).toBe("Login Google dibatalkan.");
  });
  it("explains a failed Google login", () => {
    expect(loginNotice({ konfirmasi: null, google: "gagal" })).toBe("Login Google gagal. Coba lagi.");
  });
  it("still explains an invalid confirmation link", () => {
    expect(loginNotice({ konfirmasi: "gagal", google: null })).toBe("Tautan konfirmasi tidak valid atau sudah kedaluwarsa.");
  });
  it("shows nothing without a known value", () => {
    expect(loginNotice({ konfirmasi: null, google: null })).toBeNull();
    expect(loginNotice({ konfirmasi: "x", google: "toString" })).toBeNull();
  });
});
