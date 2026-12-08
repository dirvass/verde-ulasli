/** Client-side model of the pre-opening priority-list form. Server rules live in functions/api/enquiry.ts. */

export type Season = "spring" | "summer" | "autumn" | "winter" | "flexible";
export const SEASONS: Season[] = ["spring", "summer", "autumn", "winter", "flexible"];
export const MAX_GUESTS = 14; // ALYA 8 + ZEHRA 6

export type PriorityForm = {
  name: string;
  email: string;
  phone: string;
  season: Season;
  guests: number;
  note: string;
  honeypot: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The i18n key (under `priority.`) of the first problem, or null when the form can be sent. */
export function formError(f: PriorityForm): "errRequired" | "errPhone" | null {
  if (f.name.trim().length < 2 || !EMAIL_RE.test(f.email.trim())) return "errRequired";
  const phone = f.phone.trim();
  if (phone.length > 0 && phone.length < 5) return "errPhone";
  return null;
}

export function buildLeadPayload(f: PriorityForm, locale: string) {
  return {
    kind: "lead" as const,
    name: f.name.trim(),
    email: f.email.trim(),
    phone: f.phone.trim(),
    season: f.season,
    guests: f.guests,
    note: f.note.trim(),
    locale,
    company: f.honeypot,
  };
}

/** False for the server's honeypot answer ("VRD-IGNORED") and anything that isn't a real reference. */
export function isRealReference(ref: string): boolean {
  return /^VRD-[A-Z0-9]+$/.test(ref) && ref !== "VRD-IGNORED";
}
