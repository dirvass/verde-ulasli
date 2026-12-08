import { describe, it, expect } from "vitest";
import { enquiryRows } from "./enquiryRows";

const common = { reference: "VRD-ABC123", name: "Ayşe Kaya", email: "a@b.co", note: "", createdAt: "2026-12-08T10:00:00.000Z" };

describe("enquiryRows", () => {
  it("shows season, guests and language for a priority-list lead, phone only when given", () => {
    const rows = enquiryRows({ ...common, kind: "lead", season: "summer", guests: 4, phone: "", locale: "tr" });
    expect(rows.map((r) => r.label)).toEqual(["Season", "Guests", "Name", "Email", "Language"]);
    expect(rows.find((r) => r.label === "Season")?.value).toBe("summer");
    expect(rows.find((r) => r.label === "Email")?.href).toBe("mailto:a@b.co");
  });

  it("includes the phone for a lead that left one", () => {
    const rows = enquiryRows({ ...common, kind: "lead", season: "flexible", guests: 2, phone: "+90 555", locale: "en" });
    expect(rows.find((r) => r.label === "Phone")).toEqual({ label: "Phone", value: "+90 555", href: "tel:+90 555" });
  });

  it("keeps the old reservation rows for legacy enquiries", () => {
    const rows = enquiryRows({
      ...common, villa: "ALYA", checkIn: "2027-07-01", checkOut: "2027-07-05", nights: 4, guests: "2 adults", phone: "+90 555",
    });
    expect(rows.map((r) => r.label)).toEqual(["Villa", "Dates", "Name", "Email", "Phone", "Guests"]);
    expect(rows[1].value).toBe("2027-07-01 → 2027-07-05 (4n)");
  });
});
