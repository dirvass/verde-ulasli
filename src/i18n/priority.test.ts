import { describe, it, expect } from "vitest";
import en from "./en.json";
import tr from "./tr.json";
import de from "./de.json";
import ar from "./ar.json";

type Dict = Record<string, Record<string, unknown>>;
const LOCALES: Record<string, Dict> = { en, tr, de, ar } as unknown as Record<string, Dict>;
const placeholders = (s: string) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();

const priorityKeys = Object.keys((en as unknown as Dict).priority ?? {});

describe("priority list copy", () => {
  it("has the full key set in English", () => {
    for (const k of [
      "badge", "heroTitle", "heroSub", "howTitle", "step1", "step2", "step3", "formTitle",
      "nameLabel", "namePh", "emailLabel", "emailPh", "phoneLabel", "phonePh", "seasonLabel",
      "seasonSpring", "seasonSummer", "seasonAutumn", "seasonWinter", "seasonFlexible",
      "guestsLabel", "guestsOne", "guestsOption", "guestsHint", "noteLabel", "privacyLine",
      "cta", "ctaSending", "errRequired", "errSubmit", "successEyebrow", "successTitle",
      "successBody", "successRefLabel",
    ]) {
      expect(priorityKeys, k).toContain(k);
    }
  });

  it.each(["tr", "de", "ar"])("every priority key exists in %s with matching placeholders", (loc) => {
    const dict = LOCALES[loc].priority as Record<string, unknown> | undefined;
    for (const k of priorityKeys) {
      const v = dict?.[k];
      expect(typeof v === "string" && v.trim().length > 0, `${loc}.priority.${k}`).toBe(true);
      expect(placeholders(v as string), `${loc}.priority.${k}`).toEqual(
        placeholders((en as unknown as Dict).priority[k] as string)
      );
    }
  });

  it.each(["en", "tr", "de", "ar"])("shows the 2027 opening in %s", (loc) => {
    const p = LOCALES[loc].priority as Record<string, string>;
    expect(p.badge).toContain("2027");
    expect(p.heroSub).toContain("2027");
    expect(LOCALES[loc].meta.bookingDesc as string).toContain("2027");
  });

  it("makes no booking promise in English", () => {
    const d = en as unknown as Dict;
    for (const v of [d.nav.booking, d.home.ctaReserve, d.home.closingCta]) {
      expect(v as string).not.toMatch(/reserv|book/i);
    }
    const texts = ["home", "priority", "meta"].flatMap((s) => Object.values(d[s]).filter((v) => typeof v === "string") as string[]);
    for (const t of texts) {
      expect(t).not.toMatch(/24 hours/i);
      expect(t).not.toMatch(/The land is ready/i);
    }
  });
});

describe("privacy copy", () => {
  it.each(["en", "tr", "de", "ar"])("privacy text in %s still covers email and WhatsApp messages", (loc) => {
    const body = LOCALES[loc].privacy.dataBody as string;
    expect(body).toMatch(loc === "ar" ? /واتساب/ : /WhatsApp/);
  });
});
