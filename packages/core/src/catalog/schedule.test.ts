import { describe, expect, it } from "vitest";
import { nextRunAt } from "./schedule";

const NOW = new Date("2026-11-29T10:00:00Z");
const minutesLater = (d: Date) => (d.getTime() - NOW.getTime()) / 60_000;

describe("nextRunAt", () => {
  it("uses the interval after a success", () => {
    expect(minutesLater(nextRunAt(NOW, 120, "success", 0))).toBe(120);
  });

  it("backs off after transient failures, capped at the interval", () => {
    expect([0, 1, 2, 3, 4].map((n) => minutesLater(nextRunAt(NOW, 120, "transient", n)))).toEqual([
      15, 30, 60, 120, 120,
    ]);
  });

  it("waits a day when blocked or gone", () => {
    expect(minutesLater(nextRunAt(NOW, 60, "blocked", 0))).toBe(24 * 60);
    expect(minutesLater(nextRunAt(NOW, 60, "gone", 3))).toBe(24 * 60);
  });
});
