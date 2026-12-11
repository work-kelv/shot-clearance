import { describe, expect, it } from "vitest";
import { COURT } from "./courtGeometry";
import {
  LIGHT_ORDER,
  SCENARIOS,
  SOURCES,
  countLights,
  directionRule,
  missingTip,
  scenarioById,
  verdictFor,
  zoneAt,
  type Lights,
} from "./rallyDecision";

const L = COURT.halfLength;
const all = (on: boolean): Lights => ({
  position: on,
  height: on,
  balance: on,
  opponent: on,
});

describe("rally or attack rules", () => {
  it("rule of thumb: 0–1 lights defend, 2 build, 3–4 attack", () => {
    for (let mask = 0; mask < 16; mask++) {
      const l = Object.fromEntries(
        LIGHT_ORDER.map((k, i) => [k, !!(mask & (1 << i))]),
      ) as Lights;
      const n = countLights(l);
      expect(verdictFor(l)).toBe(
        n <= 1 ? "defend" : n === 2 ? "build" : "attack",
      );
    }
  });

  it("zones: deep or outside the doubles alley is red, the baseline band yellow, inside green", () => {
    expect(zoneAt({ x: 0, y: -(L + 2) })).toBe("red");
    expect(zoneAt({ x: -(COURT.halfDoublesWidth + 0.5), y: -(L - 2) })).toBe(
      "red",
    );
    expect(zoneAt({ x: 1, y: -(L + 0.5) })).toBe("yellow");
    expect(zoneAt({ x: 1, y: -L })).toBe("yellow");
    expect(zoneAt({ x: 1, y: -(L - 3) })).toBe("green");
  });

  it("missing-light tip only when something is missing", () => {
    expect(missingTip(all(true))).toBeNull();
    expect(missingTip(all(false))).toMatch(/inside the court/);
    expect(missingTip({ ...all(true), height: false })).toMatch(
      /below the net/,
    );
  });
});

describe("scenarios", () => {
  it("has the five requested scenarios plus a deep heavy ball, each with copy", () => {
    const names = SCENARIOS.map((s) => s.name);
    for (const n of [
      "Stretched Wide Deep",
      "Neutral Baseline Cross-Court",
      "Short Ball Above Net",
      "Short Ball Below Net",
      "Opponent Out of Position",
    ])
      expect(names).toContain(n);
    for (const s of SCENARIOS)
      for (const k of ["why", "aim", "spin", "trap"] as const)
        expect(s[k].length).toBeGreaterThan(20);
  });

  it("the zone you are in agrees with the verdict and the lights", () => {
    for (const s of SCENARIOS) {
      const z = zoneAt(s.ball);
      const v = verdictFor(s.lights);
      // Never "attack" from the red zone; being behind the baseline means the position light is off.
      if (z === "red") expect(v).toBe("defend");
      expect(s.lights.position).toBe(s.ball.y > -L);
    }
    expect(verdictFor(scenarioById("stretched-wide").lights)).toBe("defend");
    expect(verdictFor(scenarioById("neutral-cross").lights)).toBe("build");
    expect(verdictFor(scenarioById("short-low").lights)).toBe("build");
    expect(verdictFor(scenarioById("short-high").lights)).toBe("attack");
    expect(verdictFor(scenarioById("opp-out").lights)).toBe("attack");
  });

  it("targets land in the opponent’s singles court; defending goes cross-court or middle", () => {
    for (const s of SCENARIOS) {
      expect(s.target.y).toBeGreaterThan(COURT.serviceLineDepth);
      expect(s.target.y).toBeLessThan(L);
      expect(Math.abs(s.target.x)).toBeLessThan(COURT.halfSinglesWidth);
      if (verdictFor(s.lights) === "defend")
        expect(directionRule(s)).toBe("cross");
    }
    // Cross-court from the left of your side lands on the right of theirs (opposite x); down the line stays on the same side.
    for (const s of SCENARIOS) {
      if (s.direction === "cross")
        expect(Math.sign(s.target.x)).toBe(-Math.sign(s.ball.x));
      if (s.direction === "line")
        expect(Math.sign(s.target.x)).toBe(Math.sign(s.ball.x));
    }
  });

  it("sources are https", () => {
    for (const s of SOURCES) expect(s.url).toMatch(/^https:\/\//);
  });
});
