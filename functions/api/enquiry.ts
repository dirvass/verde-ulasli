/**
 * Cloudflare Pages Function — enquiry submission API
 *
 * POST /api/enquiry        → public, validates, stores in KV, fires-and-forgets to Apps Script
 * GET  /api/enquiry        → admin only (Bearer ADMIN_TOKEN), returns list of enquiries (newest first)
 * DELETE /api/enquiry?id=X → admin only, removes one enquiry
 *
 * Bindings:
 *   - KV namespace AVAILABILITY (we re-use the same one with key prefix `enquiry:`)
 *   - Env vars ADMIN_TOKEN, APPS_SCRIPT_URL, APPS_SCRIPT_SECRET
 */

interface Env {
  AVAILABILITY: KVNamespace;
  ADMIN_TOKEN: string;
  APPS_SCRIPT_URL: string;
  APPS_SCRIPT_SECRET: string;
}

type Enquiry = {
  reference: string;
  villa: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  guests: string;
  name: string;
  email: string;
  phone: string;
  note: string;
  createdAt: string;
};

/* ── Priority-list leads (pre-opening) ── */

export type Season = "spring" | "summer" | "autumn" | "winter" | "flexible";
type LeadLocale = "en" | "tr" | "de" | "ar";

export type Lead = {
  kind: "lead";
  reference: string;
  name: string;
  email: string;
  phone: string;
  season: Season;
  guests: number;
  note: string;
  locale: LeadLocale;
  createdAt: string;
};

type LeadInput = Omit<Lead, "reference" | "createdAt" | "kind">;

const SEASONS: readonly Season[] = ["spring", "summer", "autumn", "winter", "flexible"];
const LEAD_LOCALES: readonly LeadLocale[] = ["en", "tr", "de", "ar"];
const MAX_GUESTS = 14; // ALYA 8 + ZEHRA 6

export function validateLead(body: unknown):
  | { ok: true; value: LeadInput }
  | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>;

  const name = trimStr(b.name, 120);
  if (name.length < 2) return { ok: false, error: "name-required" };

  const email = trimStr(b.email, 200);
  if (!EMAIL_RE.test(email)) return { ok: false, error: "email-invalid" };

  const phone = trimStr(b.phone, 60);
  if (phone.length > 0 && phone.length < 5) return { ok: false, error: "phone-invalid" };

  const season = b.season as Season;
  if (!SEASONS.includes(season)) return { ok: false, error: "invalid-season" };

  const guests = b.guests;
  if (typeof guests !== "number" || !Number.isInteger(guests) || guests < 1 || guests > MAX_GUESTS) {
    return { ok: false, error: "invalid-guests" };
  }

  const note = trimStr(b.note, 1000);
  const locale = LEAD_LOCALES.includes(b.locale as LeadLocale) ? (b.locale as LeadLocale) : "en";

  return { ok: true, value: { name, email, phone, season, guests, note, locale } };
}

/** Payload for the Apps Script webhook. Legacy fields are filled so the existing email template still reads. */
export function toNotification(lead: Lead): Record<string, unknown> {
  return {
    kind: "lead",
    reference: lead.reference,
    villa: "Priority list",
    checkIn: lead.season,
    checkOut: "",
    nights: 0,
    guests: `${lead.guests} guests`,
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    note: lead.note,
    locale: lead.locale,
  };
}

const KEY_PREFIX = "enquiry:";
const INDEX_KEY = "enquiry-index";
// The index lists every record, newest first. Records are never deleted automatically,
// so a spam flood cannot push real sign-ups out; past this cap only the index is trimmed.
const MAX_INDEX = 10000;

// Per-address throttle for the public POST (KV counter with a one-hour expiry).
const RATE_LIMIT = 5;
const RATE_WINDOW_S = 3600;

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
  "access-control-allow-headers": "content-type, authorization",
  "access-control-max-age": "86400",
};

function json(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...corsHeaders,
      ...(init.headers || {}),
    },
  });
}

function generateReference(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let out = "VRD-";
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return out;
}

function isString(v: unknown): v is string { return typeof v === "string"; }

function trimStr(v: unknown, max: number): string {
  if (!isString(v)) return "";
  return v.trim().slice(0, max);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function adminAuthOk(env: Env, request: Request): boolean {
  const expected = env.ADMIN_TOKEN || "";
  const auth = request.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!expected || !token || token.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ token.charCodeAt(i);
  return diff === 0;
}

async function readIndex(env: Env): Promise<string[]> {
  const raw = await env.AVAILABILITY.get(INDEX_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(x => typeof x === "string") : [];
  } catch { return []; }
}

async function writeIndex(env: Env, ids: string[]): Promise<void> {
  await env.AVAILABILITY.put(INDEX_KEY, JSON.stringify(ids));
}

export const onRequestOptions: PagesFunction<Env> = async () =>
  new Response(null, { status: 204, headers: corsHeaders });

export const onRequestPost: PagesFunction<Env> = async ({ env, request, waitUntil }) => {
  let body: any;
  try { body = await request.json(); } catch { return json({ error: "invalid-json" }, { status: 400 }); }

  if (await throttled(env, request)) return json({ error: "too-many" }, { status: 429 });

  // Honeypot — bots fill every field
  if (typeof body?.company === "string" && body.company.length > 0) {
    return json({ ok: true, reference: "VRD-IGNORED" });
  }

  if (body?.kind === "lead") {
    const v = validateLead(body);
    if (!v.ok) return json({ error: v.error }, { status: 400 });
    const lead: Lead = { kind: "lead", reference: generateReference(), ...v.value, createdAt: new Date().toISOString() };
    await persist(env, lead.reference, lead);
    notify(env, waitUntil, toNotification(lead));
    return json({ ok: true, reference: lead.reference });
  }

  const villa = trimStr(body?.villa, 16);
  if (villa !== "ALYA" && villa !== "ZEHRA") return json({ error: "invalid-villa" }, { status: 400 });

  const checkIn  = trimStr(body?.checkIn, 32);
  const checkOut = trimStr(body?.checkOut, 32);
  if (!ISO_DATE.test(checkIn) || !ISO_DATE.test(checkOut)) return json({ error: "invalid-dates" }, { status: 400 });
  if (checkIn >= checkOut) return json({ error: "invalid-range" }, { status: 400 });

  const name  = trimStr(body?.name, 120);
  const email = trimStr(body?.email, 200);
  const phone = trimStr(body?.phone, 60);
  if (name.length < 2)            return json({ error: "name-required" }, { status: 400 });
  if (!EMAIL_RE.test(email))      return json({ error: "email-invalid" }, { status: 400 });
  if (phone.length < 5)           return json({ error: "phone-required" }, { status: 400 });

  const guests = trimStr(body?.guests, 80) || "—";
  const note   = trimStr(body?.note, 2000);

  const nights = Number.isFinite(body?.nights) ? Math.max(0, Math.min(120, Math.floor(body.nights))) : 0;

  const reference = generateReference();
  const enq: Enquiry = {
    reference, villa, checkIn, checkOut, nights, guests, name, email, phone, note,
    createdAt: new Date().toISOString(),
  };

  await persist(env, reference, enq);
  notify(env, waitUntil, { reference, villa, checkIn, checkOut, nights, guests, name, email, phone, note });

  return json({ ok: true, reference });
};

async function persist(env: Env, reference: string, record: Enquiry | Lead): Promise<void> {
  await env.AVAILABILITY.put(KEY_PREFIX + reference, JSON.stringify(record));
  const idx = await readIndex(env);
  idx.unshift(reference);
  if (idx.length > MAX_INDEX) idx.length = MAX_INDEX;
  await writeIndex(env, idx);
}

/** True once an address has posted RATE_LIMIT times within the window; counts this attempt otherwise. */
async function throttled(env: Env, request: Request): Promise<boolean> {
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const key = `rl:enquiry:${ip}`;
  const count = Number(await env.AVAILABILITY.get(key)) || 0;
  if (count >= RATE_LIMIT) return true;
  await env.AVAILABILITY.put(key, String(count + 1), { expirationTtl: RATE_WINDOW_S });
  return false;
}

/** Fire-and-forget to Apps Script — keep the handler alive until the call lands. */
function notify(env: Env, waitUntil: (p: Promise<unknown>) => void, enquiry: Record<string, unknown>): void {
  if (!env.APPS_SCRIPT_URL || !env.APPS_SCRIPT_SECRET) return;
  waitUntil(
    fetch(env.APPS_SCRIPT_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret: env.APPS_SCRIPT_SECRET, enquiry }),
      redirect: "follow",
    }).then(() => undefined).catch(() => undefined),
  );
}

export const onRequestGet: PagesFunction<Env> = async ({ env, request }) => {
  if (!adminAuthOk(env, request)) return json({ error: "unauthorized" }, { status: 401 });
  const idx = await readIndex(env);
  const items = await Promise.all(
    idx.slice(0, 200).map(async r => {
      const raw = await env.AVAILABILITY.get(KEY_PREFIX + r);
      if (!raw) return null;
      try { return JSON.parse(raw); } catch { return null; }
    })
  );
  return json({ items: items.filter(Boolean) });
};

export const onRequestDelete: PagesFunction<Env> = async ({ env, request }) => {
  if (!adminAuthOk(env, request)) return json({ error: "unauthorized" }, { status: 401 });
  const url = new URL(request.url);
  const id = url.searchParams.get("id") || "";
  if (!id || !/^VRD-[A-Z0-9]+$/.test(id)) return json({ error: "invalid-id" }, { status: 400 });

  await env.AVAILABILITY.delete(KEY_PREFIX + id);
  const idx = await readIndex(env);
  const next = idx.filter(x => x !== id);
  if (next.length !== idx.length) await writeIndex(env, next);

  return json({ ok: true });
};
