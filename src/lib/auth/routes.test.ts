import { describe, expect, it } from "vitest";
import { authRedirect } from "./routes";

describe("authRedirect", () => {
  it("sends visitors without an account from the learning pages to the login page", () => {
    expect(authRedirect("/belajar", false)).toBe("/masuk");
    expect(authRedirect("/belajar/fathah-1", false)).toBe("/masuk");
    expect(authRedirect("/profil", false)).toBe("/masuk");
  });

  it("lets visitors without an account try the guest pages", () => {
    expect(authRedirect("/coba", false)).toBeNull();
    expect(authRedirect("/coba/huruf-1", false)).toBeNull();
  });

  it("sends signed-in users from the guest pages to the same place in their account", () => {
    expect(authRedirect("/coba", true)).toBe("/belajar");
    expect(authRedirect("/coba/huruf-2", true)).toBe("/belajar/huruf-2");
  });

  it("sends signed-in users away from the login and signup pages", () => {
    expect(authRedirect("/masuk", true)).toBe("/belajar");
    expect(authRedirect("/daftar", true)).toBe("/belajar");
  });

  it("leaves every other page alone", () => {
    expect(authRedirect("/", false)).toBeNull();
    expect(authRedirect("/", true)).toBeNull();
    expect(authRedirect("/cobalah", true)).toBeNull();
    expect(authRedirect("/belajar", true)).toBeNull();
  });
});
