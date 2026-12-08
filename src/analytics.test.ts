import { describe, it, expect, afterEach } from "vitest";
import { track } from "./analytics";

const g = globalThis as unknown as { window?: unknown; localStorage?: unknown };

function fakePosthog() {
  const calls: unknown[][] = [];
  g.window = { posthog: { capture: (...a: unknown[]) => calls.push(a) } };
  return calls;
}

function consent(value: string | null) {
  g.localStorage = { getItem: () => value, setItem: () => {} };
}

afterEach(() => {
  delete g.window;
  delete g.localStorage;
});

describe("track", () => {
  it("sends the event when analytics is loaded", () => {
    const calls = fakePosthog();
    consent(null);
    track("priority_list_signup", { season: "summer", guests: 4 });
    expect(calls).toEqual([["priority_list_signup", { season: "summer", guests: 4 }]]);
  });

  it("sends nothing after the visitor rejected analytics", () => {
    const calls = fakePosthog();
    consent("rejected");
    track("priority_list_signup", { season: "summer", guests: 4 });
    expect(calls).toEqual([]);
  });

  it("does not throw when analytics never loaded", () => {
    expect(() => track("priority_list_signup")).not.toThrow();
  });
});
