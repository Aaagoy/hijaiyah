import { describe, expect, it } from "vitest";
import { EMAIL_DOMAIN_RULE } from "./email-domains";
import {
  USERNAME_RULE,
  hasErrors,
  validateNewPassword,
  validateEmailChange,
  validatePasswordChange,
  validateSignup,
  normalizeUsername,
  validateUsername,
} from "./validation";

const valid = { username: "ahmad_23", email: "ahmad@gmail.com", password: "rahasia123" };

describe("validateSignup", () => {
  it("accepts valid input", () => {
    expect(validateSignup(valid)).toEqual({ username: undefined, email: undefined, password: undefined });
  });
  it("rejects a username shorter than 3 characters", () => {
    expect(validateSignup({ ...valid, username: "ab" }).username).toMatch(/3/);
  });
  it("rejects a username longer than 20 characters", () => {
    expect(validateSignup({ ...valid, username: "a".repeat(21) }).username).toMatch(/20/);
  });
  it("allows single spaces between words in the username", () => {
    expect(validateUsername("ahmad yusuf 23")).toBeUndefined();
    expect(validateUsername("a".repeat(9) + " " + "b".repeat(10))).toBeUndefined();
  });
  it("rejects symbols in the username", () => {
    expect(validateSignup({ ...valid, username: "ahmad 23!" }).username).toBe(USERNAME_RULE);
  });
  it("rejects spaces at the edges or doubled spaces", () => {
    expect(validateUsername(" ahmad")).toBeDefined();
    expect(validateUsername("ahmad  yusuf")).toBeDefined();
  });
  it("normalizes what the user typed: trims and single spaces, keeping capitals", () => {
    expect(normalizeUsername("  Ahmad   Yusuf ")).toBe("Ahmad Yusuf");
  });
  it("accepts capital letters in the username", () => {
    expect(validateUsername("Ahmad Yusuf")).toBeUndefined();
    expect(validateSignup({ ...valid, username: "AHMAD_23" }).username).toBeUndefined();
  });
  it("rejects an invalid email", () => {
    expect(validateSignup({ ...valid, email: "ahmad@" }).email).toBe("Format email tidak valid.");
  });
  it("rejects an email from a provider that is not on the list", () => {
    expect(validateSignup({ ...valid, email: "tesakun@jhfgjhas.hjad" }).email).toBe(EMAIL_DOMAIN_RULE);
  });
  it("accepts capitals in the email domain", () => {
    expect(validateSignup({ ...valid, email: "Ahmad@Gmail.COM" }).email).toBeUndefined();
  });
  it("rejects a password shorter than 8 characters", () => {
    expect(validateSignup({ ...valid, password: "1234567" }).password).toMatch(/8/);
  });
  it("rejects a password over the 72 bytes Supabase accepts", () => {
    expect(validateSignup({ ...valid, password: "a".repeat(72) }).password).toBeUndefined();
    expect(validateSignup({ ...valid, password: "a".repeat(73) }).password).toBe("Password terlalu panjang.");
    // 37 Arabic letters are 74 bytes.
    expect(validateSignup({ ...valid, password: "ب".repeat(37) }).password).toBe("Password terlalu panjang.");
  });
});

describe("validateNewPassword", () => {
  it("accepts a password typed the same way twice", () => {
    expect(hasErrors(validateNewPassword({ password: "rahasia123", confirm: "rahasia123" }))).toBe(false);
  });
  it("uses the same password rules as signup", () => {
    expect(validateNewPassword({ password: "1234567", confirm: "1234567" }).password).toBe("Password minimal 8 karakter.");
  });
  it("rejects a confirmation that differs", () => {
    expect(validateNewPassword({ password: "rahasia123", confirm: "rahasia124" })).toEqual({
      password: undefined,
      confirm: "Kedua password tidak sama.",
    });
  });
});

describe("validatePasswordChange", () => {
  const input = { current: "lama12345", password: "baru12345", confirm: "baru12345" };
  it("accepts a different new password typed the same way twice", () => {
    expect(hasErrors(validatePasswordChange(input))).toBe(false);
  });
  it("asks for the current password", () => {
    expect(validatePasswordChange({ ...input, current: "" }).current).toBe("Isi password lama.");
  });
  it("rejects a new password equal to the current one", () => {
    expect(validatePasswordChange({ ...input, password: "lama12345", confirm: "lama12345" }).password).toBe(
      "Password baru harus berbeda dari password lama.",
    );
  });
  it("uses the same rules for the new password", () => {
    expect(validatePasswordChange({ ...input, password: "1234567", confirm: "7654321" })).toEqual({
      current: undefined,
      password: "Password minimal 8 karakter.",
      confirm: "Kedua password tidak sama.",
    });
  });
});

describe("validateEmailChange", () => {
  const input = { email: "baru@gmail.com", current: "rahasia123", currentEmail: "lama@jhfgjhas.hjad" };

  it("accepts a new email from a common provider", () => {
    expect(validateEmailChange(input)).toEqual({ email: undefined, current: undefined });
  });
  it("rejects the email the account already has, whatever the capitals", () => {
    expect(validateEmailChange({ ...input, email: "Lama@JHFGJHAS.hjad" }).email).toBe("Email baru sama dengan email sekarang.");
  });
  it("uses the sign-up rules for the new email", () => {
    expect(validateEmailChange({ ...input, email: "baru@" }).email).toBe("Format email tidak valid.");
    expect(validateEmailChange({ ...input, email: "baru@jhfgjhas.hjad" }).email).toBe(EMAIL_DOMAIN_RULE);
  });
  it("asks for the current password", () => {
    expect(validateEmailChange({ ...input, current: "" }).current).toBe("Isi password saat ini.");
  });
});
