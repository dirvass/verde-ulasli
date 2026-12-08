import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

describe("public/llms.txt", () => {
  it("describes the priority list, not an enquiry form", () => {
    const txt = readFileSync(new URL("../public/llms.txt", import.meta.url), "utf-8");
    expect(txt).toContain("2027");
    expect(txt).toMatch(/priority list/i);
    expect(txt).not.toMatch(/enquiry form/i);
    expect(txt).not.toMatch(/opening date not yet announced/i);
  });
});
