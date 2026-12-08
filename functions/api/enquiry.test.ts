import { describe, it, expect } from "vitest";
import { validateLead, toNotification, onRequestPost, type Lead } from "./enquiry";

const fullLead = {
  kind: "lead",
  name: "Ayşe Kaya",
  email: "a@b.co",
  phone: "+90 555 111 22 33",
  season: "summer",
  guests: 4,
  note: "hi",
  locale: "tr",
};

function fakeEnv() {
  const store = new Map<string, string>();
  const kv = {
    get: async (k: string) => store.get(k) ?? null,
    put: async (k: string, v: string) => { store.set(k, v); },
    delete: async (k: string) => { store.delete(k); },
  };
  return { store, env: { AVAILABILITY: kv, ADMIN_TOKEN: "x", APPS_SCRIPT_URL: "", APPS_SCRIPT_SECRET: "" } };
}

async function post(env: unknown, body: unknown) {
  const request = new Request("https://verde-ulasli.com/api/enquiry", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (onRequestPost as any)({ env, request, waitUntil: () => {} }) as Promise<Response>;
}

describe("validateLead", () => {
  it("accepts a complete lead", () => {
    const r = validateLead(fullLead);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.guests).toBe(4);
    expect(r.value.season).toBe("summer");
    expect(r.value.locale).toBe("tr");
    expect(r.value.phone).toBe("+90 555 111 22 33");
  });

  it("accepts a lead without phone", () => {
    const { phone: _omit, ...noPhone } = fullLead;
    const r = validateLead(noPhone);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.phone).toBe("");
  });

  it.each([
    [{ name: "A" }, "name-required"],
    [{ email: "x@" }, "email-invalid"],
    [{ phone: "123" }, "phone-invalid"],
    [{ season: "monsoon" }, "invalid-season"],
    [{ guests: 0 }, "invalid-guests"],
    [{ guests: 15 }, "invalid-guests"],
    [{ guests: 2.5 }, "invalid-guests"],
    [{ guests: "4" }, "invalid-guests"],
  ])("rejects %o with %s", (patch, error) => {
    const r = validateLead({ ...fullLead, ...patch });
    expect(r).toEqual({ ok: false, error });
  });

  it("normalises locale, note length and name whitespace", () => {
    const r = validateLead({ ...fullLead, locale: "fr", note: "n".repeat(1500), name: "  Ayşe Kaya  " });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.locale).toBe("en");
    expect(r.value.note.length).toBe(1000);
    expect(r.value.name).toBe("Ayşe Kaya");
  });
});

describe("toNotification", () => {
  it("keeps the legacy fields the email template prints", () => {
    const lead: Lead = {
      kind: "lead", reference: "VRD-ABC123", name: "Ayşe Kaya", email: "a@b.co", phone: "",
      season: "summer", guests: 4, note: "hi", locale: "tr", createdAt: "2026-12-08T10:00:00.000Z",
    };
    expect(toNotification(lead)).toMatchObject({
      kind: "lead", reference: "VRD-ABC123", villa: "Priority list", checkIn: "summer", checkOut: "",
      nights: 0, guests: "4 guests", name: "Ayşe Kaya", email: "a@b.co", phone: "", note: "hi", locale: "tr",
    });
  });
});

describe("POST /api/enquiry", () => {
  it("legacy enquiry path unchanged", async () => {
    const { env } = fakeEnv();
    const res = await post(env, {
      villa: "ALYA", checkIn: "2027-07-01", checkOut: "2027-07-05", nights: 4,
      guests: "2 adults", name: "Ayşe Kaya", email: "a@b.co", phone: "+90 555 111 22 33", note: "",
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.reference).toMatch(/^VRD-/);
  });

  it("stores a lead marked as such", async () => {
    const { env, store } = fakeEnv();
    const res = await post(env, fullLead);
    expect(res.status).toBe(200);
    const { reference } = await res.json();
    expect(reference).toMatch(/^VRD-/);
    const saved = JSON.parse(store.get(`enquiry:${reference}`) ?? "{}");
    expect(saved).toMatchObject({ kind: "lead", season: "summer", guests: 4, reference });
    expect(JSON.parse(store.get("enquiry-index") ?? "[]")).toEqual([reference]);
  });

  it("rejects an invalid lead with 400", async () => {
    const { env } = fakeEnv();
    const res = await post(env, { ...fullLead, email: "nope" });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "email-invalid" });
  });
});

async function postFrom(env: unknown, ip: string, body: unknown) {
  const request = new Request("https://verde-ulasli.com/api/enquiry", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": ip },
    body: JSON.stringify(body),
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (onRequestPost as any)({ env, request, waitUntil: () => {} }) as Promise<Response>;
}

describe("abuse protection", () => {
  it("keeps the oldest records when the list grows past 1,000", async () => {
    const { env, store } = fakeEnv();
    const old = Array.from({ length: 1000 }, (_, i) => `VRD-OLD${i}`);
    store.set("enquiry-index", JSON.stringify(old));
    store.set("enquiry:VRD-OLD999", JSON.stringify({ reference: "VRD-OLD999" }));
    const res = await post(env, fullLead);
    expect(res.status).toBe(200);
    expect(store.has("enquiry:VRD-OLD999")).toBe(true);
    expect(JSON.parse(store.get("enquiry-index") ?? "[]")).toContain("VRD-OLD999");
  });

  it("throttles more than 5 posts per hour from one address", async () => {
    const { env } = fakeEnv();
    for (let i = 0; i < 5; i++) {
      expect((await postFrom(env, "203.0.113.7", fullLead)).status).toBe(200);
    }
    const sixth = await postFrom(env, "203.0.113.7", fullLead);
    expect(sixth.status).toBe(429);
    expect(await sixth.json()).toEqual({ error: "too-many" });
    expect((await postFrom(env, "198.51.100.2", fullLead)).status).toBe(200);
  });
});
