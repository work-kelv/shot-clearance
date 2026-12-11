import { describe, expect, it } from "vitest";
import { COURT } from "./courtGeometry";
import {
  GOAL_ORDER,
  PATTERNS,
  SOURCES,
  SOURCE_ORDER,
  TARGET_ORDER,
  diagram,
  filterPatterns,
  patternById,
  serveFor,
  type Court,
  type Hand,
} from "./servePlusOne";

const L = COURT.halfLength;
const HW = COURT.halfSinglesWidth;
const SL = COURT.serviceLineDepth;
const COURTS: Court[] = ["deuce", "ad"];
const HANDS: Hand[] = ["right", "left"];

describe("serve + 1 library", () => {
  it("has the 7 patterns, each with full copy and at least one https source", () => {
    expect(PATTERNS).toHaveLength(7);
    expect(new Set(PATTERNS.map((p) => p.id)).size).toBe(7);
    for (const p of PATTERNS) {
      for (const k of [
        "name",
        "summary",
        "serveNote",
        "returnTendency",
        "plusOne",
        "tip",
        "mistake",
      ] as const)
        expect(p[k].length).toBeGreaterThan(10);
      expect(p.targets.length).toBeGreaterThan(0);
      expect(p.goals.length).toBeGreaterThan(0);
      expect(p.sources.length).toBeGreaterThan(0);
      for (const s of p.sources) expect(SOURCES[s].url).toMatch(/^https:\/\//);
    }
    expect([...SOURCE_ORDER].sort()).toEqual(Object.keys(SOURCES).sort());
  });

  it("every serve target and goal filter finds something", () => {
    for (const t of TARGET_ORDER)
      expect(filterPatterns("", t, "all").length).toBeGreaterThan(0);
    for (const g of GOAL_ORDER)
      expect(filterPatterns("", "all", g).length).toBeGreaterThan(0);
  });

  it("search matches words anywhere in the copy, all words required", () => {
    expect(filterPatterns("big v", "all", "all").map((p) => p.id)).toContain(
      "big-v",
    );
    expect(filterPatterns("KICK", "all", "all").map((p) => p.id)).toContain(
      "kick-forehand",
    );
    expect(filterPatterns("net volley", "all", "all").map((p) => p.id)).toEqual(
      ["approach"],
    );
    expect(filterPatterns("zzz", "all", "all")).toEqual([]);
    expect(filterPatterns("", "body", "approach")).toEqual([]);
  });
});

describe("serve + 1 geometry", () => {
  it("the serve bounces in the right box and every point stays on court", () => {
    for (const p of PATTERNS)
      for (const c of COURTS)
        for (const h of HANDS) {
          const d = diagram(p, c, h);
          const sign = c === "deuce" ? -1 : 1; // deuce box is screen left
          expect(d.bounce.y).toBeGreaterThan(0);
          expect(d.bounce.y).toBeLessThan(SL);
          expect(Math.sign(d.bounce.x)).toBe(sign);
          expect(Math.abs(d.bounce.x)).toBeLessThan(HW);
          expect(d.server.y).toBeLessThan(-L);
          // Return lands in the server's half, the +1 in the returner's half, both in the singles court.
          const z = d.returnZone.c;
          expect(z.y).toBeLessThan(0);
          expect(z.y).toBeGreaterThan(-L);
          expect(Math.abs(z.x)).toBeLessThan(HW);
          expect(d.plusOne.y).toBeGreaterThan(SL);
          expect(d.plusOne.y).toBeLessThan(L);
          expect(Math.abs(d.plusOne.x)).toBeLessThan(HW);
        }
  });

  it("the ad court mirrors the deuce court for court-based patterns", () => {
    for (const id of ["big-v", "wide-wrong-foot", "t-open-side"] as const) {
      const a = diagram(patternById(id), "deuce", "right");
      const b = diagram(patternById(id), "ad", "right");
      expect(b.bounce.x).toBeCloseTo(-a.bounce.x);
      expect(b.plusOne.x).toBeCloseTo(-a.plusOne.x);
    }
  });

  it("Big V goes away from the returner; wrong-foot and behind-the-back V go back where they came from", () => {
    for (const c of COURTS) {
      const v = diagram(patternById("big-v"), c, "right");
      expect(Math.sign(v.plusOne.x)).toBe(-Math.sign(v.returnerContact.x));
      const wf = diagram(patternById("wide-wrong-foot"), c, "right");
      expect(Math.sign(wf.plusOne.x)).toBe(Math.sign(wf.returnerContact.x));
      const t = diagram(patternById("t-open-side"), c, "right");
      expect(Math.sign(t.plusOne.x)).toBe(Math.sign(t.returnerStart.x));
    }
  });

  it("weak-side patterns hit the backhand: screen right for a right-hander, left for a lefty", () => {
    for (const id of [
      "t-weak-side",
      "body-weak-side",
      "kick-forehand",
      "approach",
    ] as const)
      for (const c of COURTS) {
        expect(diagram(patternById(id), c, "right").plusOne.x).toBeGreaterThan(
          0,
        );
        expect(diagram(patternById(id), c, "left").plusOne.x).toBeLessThan(0);
      }
  });

  it("the second-serve kick goes to the backhand", () => {
    const k = patternById("kick-forehand");
    expect(serveFor(k, "deuce", "right")).toBe("t");
    expect(serveFor(k, "ad", "right")).toBe("wide");
    expect(serveFor(k, "deuce", "left")).toBe("wide");
    expect(serveFor(k, "ad", "left")).toBe("t");
  });

  it("only the approach pattern sends the server to the net", () => {
    for (const p of PATTERNS)
      expect(diagram(p, "deuce", "right").serverNet !== null).toBe(
        p.id === "approach",
      );
  });
});
