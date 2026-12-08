import React, { useEffect, useState } from "react";
import TopNav from "./components/TopNav";
import Footer from "./components/Footer";
import { useLanguage } from "./i18n/LanguageContext";
import { usePageMeta } from "./hooks/usePageMeta";
import { track } from "./analytics";
import { SEASONS, MAX_GUESTS, formError, buildLeadPayload, isRealReference, type PriorityForm, type Season } from "./lib/priorityForm";
import "./styles/BookingPage.css";
import "./styles/PriorityListPage.css";

const SEASON_KEY: Record<Season, string> = {
  spring: "priority.seasonSpring",
  summer: "priority.seasonSummer",
  autumn: "priority.seasonAutumn",
  winter: "priority.seasonWinter",
  flexible: "priority.seasonFlexible",
};

const NOTE_MAX = 1000;

/** Pre-opening /book: a short priority-list sign-up instead of reservations. */
export default function PriorityListPage() {
  usePageMeta("meta.bookingTitle", "meta.bookingDesc");
  const { t, locale } = useLanguage();

  const [heroVis, setHeroVis] = useState(false);
  const [form, setForm] = useState<PriorityForm>({
    name: "", email: "", phone: "", season: "flexible", guests: 2, note: "", honeypot: "",
  });
  const [error, setError] = useState<"errRequired" | "errPhone" | "errSubmit" | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [reference, setReference] = useState<string | null>(null);

  useEffect(() => { const tm = setTimeout(() => setHeroVis(true), 100); return () => clearTimeout(tm); }, []);

  const set = <K extends keyof PriorityForm>(k: K, v: PriorityForm[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (error) setError(null);
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    const problem = formError(form);
    if (problem) { setError(problem); return; }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/enquiry", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(buildLeadPayload(form, locale)),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json();
      const ref = String(body?.reference || "—");
      setReference(ref);
      if (isRealReference(ref)) track("priority_list_signup", { season: form.season, guests: form.guests });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setError("errSubmit");
    } finally {
      setSubmitting(false);
    }
  }

  const invalidName = error === "errRequired" && form.name.trim().length < 2;
  const invalidEmail = error === "errRequired" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim());

  return (
    <>
      <header className={`bk-hero pl-hero ${heroVis ? "bk-hero--vis" : ""}`}>
        <div className="bk-hero__bg" aria-hidden="true" />
        <div className="bk-hero__ov" aria-hidden="true" />
        <TopNav />
        <div className="bk-hero__ct">
          <span className="bk-hero__badge">{t("priority.badge")}</span>
          <h1 className="bk-hero__title">{t("priority.heroTitle")}</h1>
          <div className="bk-hero__line" />
          <p className="bk-hero__sub">{t("priority.heroSub")}</p>
        </div>
      </header>

      {reference ? (
        <main className="bk bk--success">
          <section className="bk-success">
            <span className="bk-success__eyebrow">{t("priority.successEyebrow")}</span>
            <h2 className="bk-success__title">{t("priority.successTitle")}</h2>
            <div className="bk-success__line" aria-hidden="true" />
            <p className="bk-success__body">{t("priority.successBody")}</p>
            <div className="bk-success__ref">
              <span className="bk-success__refLabel">{t("priority.successRefLabel")}</span>
              <strong className="bk-success__refValue tnum">{reference}</strong>
            </div>
          </section>
        </main>
      ) : (
        <main className="bk">
          <section className="bk__section">
            <h2 className="bk__section-title">{t("priority.howTitle")}</h2>
            <ol className="pl-steps">
              {(["step1", "step2", "step3"] as const).map((k, i) => (
                <li key={k} className="pl-steps__item">
                  <span className="bk__step" aria-hidden="true">{i + 1}</span>
                  <p className="pl-steps__text">{t(`priority.${k}`)}</p>
                </li>
              ))}
            </ol>
          </section>

          <form className="bk__section pl-form" onSubmit={submit} noValidate>
            <h2 className="bk__section-title">{t("priority.formTitle")}</h2>

            <div className="bk-contact pl-form__contact">
              <label className="bk-field">
                <span className="bk-field__label">{t("priority.nameLabel")}</span>
                <input
                  type="text" className="bk-field__input" autoComplete="name"
                  value={form.name} placeholder={t("priority.namePh")}
                  onChange={(e) => set("name", e.target.value.slice(0, 120))}
                  aria-invalid={invalidName}
                />
              </label>
              <label className="bk-field">
                <span className="bk-field__label">{t("priority.emailLabel")}</span>
                <input
                  type="email" className="bk-field__input" autoComplete="email" inputMode="email" dir="ltr"
                  value={form.email} placeholder={t("priority.emailPh")}
                  onChange={(e) => set("email", e.target.value.slice(0, 200))}
                  aria-invalid={invalidEmail}
                />
              </label>
              <label className="bk-field">
                <span className="bk-field__label">{t("priority.phoneLabel")}</span>
                <input
                  type="tel" className="bk-field__input" autoComplete="tel" inputMode="tel" dir="ltr"
                  value={form.phone} placeholder={t("priority.phonePh")}
                  onChange={(e) => set("phone", e.target.value.slice(0, 60))}
                  aria-invalid={error === "errPhone"}
                />
              </label>
            </div>

            <fieldset className="pl-seasons">
              <legend className="bk-field__label">{t("priority.seasonLabel")}</legend>
              <div className="pl-seasons__row">
                {SEASONS.map((s) => (
                  <label key={s} className={`pl-pill ${form.season === s ? "pl-pill--on" : ""}`}>
                    <input
                      type="radio" name="season" value={s} className="pl-pill__input"
                      checked={form.season === s} onChange={() => set("season", s)}
                    />
                    {t(SEASON_KEY[s])}
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="bk-field pl-guests">
              <span className="bk-field__label">{t("priority.guestsLabel")}</span>
              <select
                className="bk-field__input" value={form.guests}
                onChange={(e) => set("guests", Number(e.target.value))}
              >
                {Array.from({ length: MAX_GUESTS }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n === 1 ? t("priority.guestsOne") : t("priority.guestsOption", { n })}
                  </option>
                ))}
              </select>
              <span className="pl-hint">{t("priority.guestsHint")}</span>
            </label>

            <label className="bk-field pl-note">
              <span className="bk-field__label">{t("priority.noteLabel")}</span>
              <textarea
                className="bk-textarea" rows={3} maxLength={NOTE_MAX}
                value={form.note} onChange={(e) => set("note", e.target.value.slice(0, NOTE_MAX))}
              />
            </label>

            <input
              type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" className="bk-honeypot"
              value={form.honeypot} onChange={(e) => set("honeypot", e.target.value)}
            />

            <div className="bk-submit">
              {error && <div className="bk-warn" role="alert">{t(`priority.${error}`)}</div>}
              <button type="submit" className="bk-cta bk-cta--primary bk-cta--wide" disabled={submitting}>
                {submitting ? t("priority.ctaSending") : t("priority.cta")}
              </button>
              <p className="pl-privacy">{t("priority.privacyLine")}</p>
            </div>
          </form>
        </main>
      )}

      <Footer />
    </>
  );
}
