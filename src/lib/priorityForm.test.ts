import { describe, it, expect } from "vitest";
import { formError, buildLeadPayload, type PriorityForm } from "./priorityForm";

const base: PriorityForm = {
  name: "Ayşe Kaya", email: "a@b.co", phone: "", season: "flexible", guests: 2, note: "", honeypot: "",
};

describe("formError", () => {
  it("passes a minimal valid form (no phone)", () => {
    expect(formError(base)).toBeNull();
  });
  it("asks for name and email", () => {
    expect(formError({ ...base, name: " A " })).toBe("errRequired");
    expect(formError({ ...base, email: "x@" })).toBe("errRequired");
  });
  it("flags a phone that is too short but allows empty", () => {
    expect(formError({ ...base, phone: "123" })).toBe("errPhone");
    expect(formError({ ...base, phone: "   " })).toBeNull();
  });
});

describe("buildLeadPayload", () => {
  it("trims, marks the kind and passes guests as a number", () => {
    expect(buildLeadPayload({ ...base, name: "  Ayşe Kaya ", phone: " +90 555 ", guests: 4, season: "summer" }, "tr")).toEqual({
      kind: "lead", name: "Ayşe Kaya", email: "a@b.co", phone: "+90 555", season: "summer",
      guests: 4, note: "", locale: "tr", company: "",
    });
  });
});
