import { describe, expect, it } from "vitest";
import { canChangeEmail, needsEmailChange } from "./account";

const EMAIL = ["email"];
const LINKED = ["email", "google"];

describe("needsEmailChange", () => {
  it("asks an email account on a made-up domain to change it", () => {
    expect(needsEmailChange({ email: "tesakun@jhfgjhas.hjad", providers: EMAIL })).toBe(true);
  });

  it("leaves an email account on a common provider alone", () => {
    expect(needsEmailChange({ email: "ahmad@gmail.com", providers: EMAIL })).toBe(false);
  });

  it("leaves accounts that use Google alone, whatever the domain", () => {
    expect(needsEmailChange({ email: "guru@sekolah.sch.id", providers: LINKED })).toBe(false);
    expect(needsEmailChange({ email: "guru@sekolah.sch.id", providers: ["google"] })).toBe(false);
  });

  it("leaves an account without an email alone", () => {
    expect(needsEmailChange({ email: "", providers: EMAIL })).toBe(false);
  });
});

describe("canChangeEmail", () => {
  it("lets an email account change its email", () => {
    expect(canChangeEmail({ email: "ahmad@gmail.com", providers: EMAIL })).toBe(true);
  });

  it("keeps the email of an account that uses Google, which follows the Google account", () => {
    expect(canChangeEmail({ email: "ahmad@gmail.com", providers: LINKED })).toBe(false);
  });
});
