import { describe, expect, it } from "vitest";
import { COMMON_EMAIL_DOMAINS, isCommonEmailDomain } from "./email-domains";

describe("isCommonEmailDomain", () => {
  it("accepts every listed provider", () => {
    for (const domain of COMMON_EMAIL_DOMAINS) expect(isCommonEmailDomain(`nama@${domain}`), domain).toBe(true);
  });

  it("ignores capitals in the domain", () => {
    expect(isCommonEmailDomain("Ahmad@Gmail.COM")).toBe(true);
  });

  it.each([
    ["a made-up domain", "tesakun@jhfgjhas.hjad"],
    ["a look-alike name", "a@fakegmail.com"],
    ["a longer domain that starts the same", "a@gmail.com.co"],
    ["a subdomain", "a@mail.gmail.com"],
    ["a listed domain before another @", "a@gmail.com@evil.id"],
    ["no domain", "ahmad@"],
  ])("rejects %s", (_name, email) => {
    expect(isCommonEmailDomain(email)).toBe(false);
  });

  it("keeps the list lower-case and free of duplicates", () => {
    expect(COMMON_EMAIL_DOMAINS.every((d) => d === d.toLowerCase())).toBe(true);
    expect(new Set(COMMON_EMAIL_DOMAINS).size).toBe(COMMON_EMAIL_DOMAINS.length);
  });
});
