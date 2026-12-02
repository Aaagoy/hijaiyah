import { describe, expect, it } from "vitest";
import { normalizeDisplayName, validateDisplayName } from "./display-name";

// Invisible characters, spelled by code point so the source stays readable.
const ZWJ = String.fromCodePoint(0x200d); // zero-width joiner, glues emoji together
const VS16 = String.fromCodePoint(0xfe0f); // emoji variation selector
const KEYCAP = String.fromCodePoint(0x20e3); // combining enclosing keycap
const RLO = String.fromCodePoint(0x202e); // right-to-left override: flips the text after it
const ZWSP = String.fromCodePoint(0x200b); // zero-width space
const HANGUL_FILLER = String.fromCodePoint(0x3164); // renders as an empty box or nothing
const BELL = String.fromCodePoint(0x0007); // a control character

const FAMILY = `👨${ZWJ}👩${ZWJ}👧`; // one emoji on screen, 5 code points
const KEYCAP_ONE = `1${VS16}${KEYCAP}`; // 1️⃣

const EMPTY = "Nama tampilan tidak boleh kosong.";
const BLOCKED = "Nama tampilan memuat karakter yang tidak bisa dipakai.";
const NOTHING_VISIBLE = "Nama tampilan harus memuat huruf, angka, simbol, atau emoji.";
const TOO_MANY = "Nama tampilan maksimal 20 karakter.";
const TOO_LONG = "Nama tampilan terlalu panjang.";

describe("normalizeDisplayName", () => {
  it("turns tabs, line breaks and repeated spaces into single spaces and trims the ends", () => {
    expect(normalizeDisplayName(" Ahmad\t\n😎 ")).toBe("Ahmad 😎");
    expect(normalizeDisplayName("Ahmad   ™")).toBe("Ahmad ™");
  });
});

describe("validateDisplayName", () => {
  it.each([
    ["an emoji after a name", "Ahmad 😎"],
    ["emoji sequences: family, flag, skin tone, keycap", `${FAMILY} 🇮🇩 👍🏽 ${KEYCAP_ONE}`],
    ["20 emoji", "😎".repeat(20)],
    ["punctuation only", "!!!"],
    ["symbols", "Ahmad™ ★"],
    ["Arabic letters", "أحمد"],
  ])("accepts %s", (_label, name) => {
    expect(validateDisplayName(name)).toBeUndefined();
  });

  it("rejects an empty name", () => {
    expect(validateDisplayName("")).toBe(EMPTY);
  });

  it("counts each emoji as one character, allowing at most 20", () => {
    expect(validateDisplayName("😎".repeat(21))).toBe(TOO_MANY);
    expect(validateDisplayName("a".repeat(21))).toBe(TOO_MANY);
  });

  it("rejects names longer than the database allows, even within 20 characters", () => {
    // 13 family emoji: 13 characters on screen, 65 code points.
    expect(validateDisplayName(FAMILY.repeat(13))).toBe(TOO_LONG);
    expect(validateDisplayName(FAMILY.repeat(12))).toBeUndefined();
  });

  it.each([
    ["a text-direction override", `a${RLO}b`],
    ["a zero-width space", `Ahmad${ZWSP}yusuf`],
    ["a character that looks empty", HANGUL_FILLER],
    ["a control character", `a${BELL}b`],
  ])("rejects %s", (_label, name) => {
    expect(validateDisplayName(name)).toBe(BLOCKED);
  });

  it("asks for something visible when only joiners are left", () => {
    expect(validateDisplayName(ZWJ + VS16)).toBe(NOTHING_VISIBLE);
  });
});
