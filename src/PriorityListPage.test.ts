import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { LanguageProvider } from "./i18n/LanguageContext";
import PriorityListPage from "./PriorityListPage";
import { isRealReference } from "./lib/priorityForm";

describe("PriorityListPage", () => {
  it("keeps the email field left-to-right for Arabic visitors", () => {
    const html = renderToStaticMarkup(
      React.createElement(MemoryRouter, null,
        React.createElement(LanguageProvider, null, React.createElement(PriorityListPage)))
    );
    const email = html.match(/<input[^>]*type="email"[^>]*>/)?.[0] ?? "";
    expect(email).toContain('dir="ltr"');
  });
});

describe("isRealReference", () => {
  it("is false for the honeypot answer so bots are not counted", () => {
    expect(isRealReference("VRD-IGNORED")).toBe(false);
    expect(isRealReference("—")).toBe(false);
    expect(isRealReference("VRD-7KQ2MZ")).toBe(true);
  });
});
