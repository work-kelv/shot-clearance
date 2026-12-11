/**
 * Serve + 1 encyclopedia: the common serve + first-groundstroke patterns, with the copy for each,
 * their sources, and the geometry to draw the serve, the expected return zone and the +1 target.
 *
 * Coordinates are metres, net at y = 0, the server at the bottom (y < 0), the returner at the top
 * (y > 0), x to the right on screen. Deuce court: the server stands right of the centre mark and
 * serves into the box at the top left. The ad court mirrors x for everything court-based; the
 * returner's backhand side depends on their hand, not the court: a right-hander facing the server
 * has the backhand on screen right (x > 0).
 */
import { COURT, type Vec2 } from "./courtGeometry";

export type ServeTarget = "wide" | "t" | "body";
export type Goal = "open-court" | "weak-side" | "wrong-foot" | "approach";
export type Court = "deuce" | "ad";
export type Hand = "right" | "left";
export type PatternId =
  | "big-v"
  | "wide-wrong-foot"
  | "t-weak-side"
  | "t-open-side"
  | "body-weak-side"
  | "approach"
  | "kick-forehand";
export type SourceId =
  | "blicher"
  | "sportplan"
  | "annacone"
  | "zink"
  | "atp-brain-game"
  | "atp-alcaraz";

export const TARGET_LABEL: Record<ServeTarget, string> = {
  wide: "Wide",
  t: "T",
  body: "Body",
};
export const GOAL_LABEL: Record<Goal, string> = {
  "open-court": "Open Court",
  "weak-side": "Weak Side",
  "wrong-foot": "Wrong-Foot",
  approach: "Approach / Net",
};
export const GOAL_ORDER: Goal[] = [
  "open-court",
  "weak-side",
  "wrong-foot",
  "approach",
];
export const TARGET_ORDER: ServeTarget[] = ["wide", "t", "body"];

export interface Source {
  id: SourceId;
  /** Short tag shown on cards. */
  tag: string;
  label: string;
  url: string;
  /** What it backs up here. */
  supports: string;
}

export const SOURCES: Record<SourceId, Source> = {
  blicher: {
    id: "blicher",
    tag: "Blicher & Weber",
    label: "Adam Blicher: The most effective serving patterns (2020)",
    url: "https://www.adamblicher.com/articles/the-most-effective-serving-patterns/",
    supports:
      "Research with Prof. Weber on the first four strokes of top ATP players, splitting the box into wide, body and T. The big V (serve wide, +1 to the free corner) is the most played pattern but not the one with the highest win rate. After a wide serve the return mostly comes back to a right-hander’s forehand, and the returner has to stop and change direction. The “behind the back V” (serve T, +1 back to the corner the returner came from) is called the most effective.",
  },
  sportplan: {
    id: "sportplan",
    tag: "Sportplan",
    label: "Sportplan: Serve Plus One, winning the point with your second shot",
    url: "https://www.sportplan.net/drills/Tennis/trends/serve-plus-one-patterns-2025-08.jsp",
    supports:
      "Deuce wide serve pulls the returner off the court and opens the space for the next shot; body or T serves jam the returner and give a short reply; a second serve should have a location and a plan (e.g. kick to the backhand). Mistakes: a short wide serve lets the returner step in, recovering to the middle out of habit, a flat second serve “hit with hope”.",
  },
  annacone: {
    id: "annacone",
    tag: "Annacone (USPTA)",
    label:
      "Long Island Tennis Magazine: Serve wide, approach to the opening (Steve Annacone, 2021)",
    url: "https://longislandtennismagazine.com/article/tip-week-serve-wide-approach-opening/",
    supports:
      "A wide serve pushes the opponent off the court and leaves a big area for the next shot; keep the first shot after the return deep and treat it as an approach, not a winner, then move in. In the ad court a kick serve works well before a forehand inside-in.",
  },
  zink: {
    id: "zink",
    tag: "TennisPlayer",
    label: "TennisPlayer: Opening the Court, Pattern 15 (George Zink, 2019)",
    url: "https://www.tennisplayer.net/article/opening-the-court-pattern-15/",
    supports:
      "A wide serve sends the next ball off the court, which sets up an attack to the open court (members article; preview).",
  },
  "atp-brain-game": {
    id: "atp-brain-game",
    tag: "ATP Brain Game",
    label:
      "ATP Tour Brain Game (Craig O’Shannessy): Sinner v Fritz, Turin final 2024",
    url: "https://www.atptour.com/en/news/brain-game-sinner-fritz-turin-final-2024",
    supports:
      "Short rallies decide matches: 74% of points in that final were 0–4 shot rallies, the range the serve and +1 live in.",
  },
  "atp-alcaraz": {
    id: "atp-alcaraz",
    tag: "ATP Beyond the Numbers",
    label:
      "ATP Tour: Why Carlos Alcaraz’s first-strike tennis is key on grass (2023)",
    url: "https://www.atptour.com/en/news/alcaraz-infosys-beyond-the-numbers-wimbledon-2023",
    supports:
      "First-strike tennis: around 70% of Alcaraz’s points in that run were 0–4 shot rallies.",
  },
};
export const SOURCE_ORDER: SourceId[] = [
  "blicher",
  "atp-brain-game",
  "atp-alcaraz",
  "sportplan",
  "annacone",
  "zink",
];

export interface Pattern {
  id: PatternId;
  name: string;
  summary: string;
  /** Serve targets this pattern uses (for filtering); `serveFor` picks the one drawn. */
  targets: ServeTarget[];
  serveNote: string;
  returnTendency: string;
  plusOne: string;
  tip: string;
  mistake: string;
  goals: Goal[];
  sources: SourceId[];
}

export const PATTERNS: Pattern[] = [
  {
    id: "big-v",
    name: "Wide + Open Court (“Big V”)",
    summary:
      "Serve wide to drag them off the court, then send the +1 into the far, open corner.",
    targets: ["wide"],
    serveNote:
      "Wide: slice (deuce) or kick (ad) that keeps moving away from the sideline.",
    returnTendency:
      "Usually cross-court or through the middle while they’re stretched; for a right-handed server it often comes back to the forehand.",
    plusOne:
      "Into the wide-open opposite corner: it maximises how far the returner has to run.",
    tip: "Serve deep enough that the returner can’t step in; aim the +1 a metre inside the line, not at it.",
    mistake:
      "A short wide serve: the returner steps in and takes the angle away from you.",
    goals: ["open-court"],
    sources: ["blicher", "sportplan", "zink"],
  },
  {
    id: "wide-wrong-foot",
    name: "Wide + Wrong-Foot / Behind",
    summary:
      "Serve wide, then hit the +1 back behind them as they sprint to cover the open court.",
    targets: ["wide"],
    serveNote: "Wide: slice or kick that pulls them off the court.",
    returnTendency:
      "Cross-court while the returner starts recovering hard toward the centre.",
    plusOne:
      "Back behind the returner, into the corner they’re leaving, to catch them changing direction.",
    tip: "Use it after you’ve shown the Big V a few times: they start leaving early, and the space behind opens.",
    mistake:
      "Going behind when they’re still stranded wide: that’s the one time the open court is the better ball.",
    goals: ["wrong-foot"],
    sources: ["blicher"],
  },
  {
    id: "t-weak-side",
    name: "T Serve + Weak Side",
    summary:
      "Serve down the T to cut off their angles, then attack the weaker wing.",
    targets: ["t"],
    serveNote: "T: flat for pace, or slice/kick that jams the middle.",
    returnTendency:
      "Shorter, angle-limited reply: from the middle they have little width to work with.",
    plusOne:
      "To the returner’s weaker wing (often the backhand) with heavy topspin or pace to take control.",
    tip: "Hit the +1 with margin and depth to the weak side; the goal is control, not an outright winner.",
    mistake:
      "Changing direction off a deep, fast return: if it comes back hard, play through the middle and wait.",
    goals: ["weak-side"],
    sources: ["sportplan"],
  },
  {
    id: "t-open-side",
    name: "T Serve + Open Side (“behind the back V”)",
    summary:
      "Serve down the T so they move to the middle, then hit the +1 into the corner they came from.",
    targets: ["t"],
    serveNote: "T: flat or slice down the centre line.",
    returnTendency:
      "Central or slightly angled, depending on their grip and stance.",
    plusOne:
      "The open corner they left when they moved to the T: they have to stop and change direction.",
    tip: "Watch where they recover after the return: if they shade toward the middle, the corner they left is open.",
    mistake:
      "Hitting the +1 back through the middle, straight to where they’re standing.",
    goals: ["open-court", "wrong-foot"],
    sources: ["blicher"],
  },
  {
    id: "body-weak-side",
    name: "Body Serve + Weak Side / Middle",
    summary: "Jam them with a body serve, then step in and attack the floater.",
    targets: ["body"],
    serveNote:
      "Body: at the hitting hip or shoulder so they can’t extend their arms.",
    returnTendency: "Often a short, floating or weak return near the middle.",
    plusOne:
      "Step in and attack the weak side or the open space with a forehand (inside-out or around the backhand).",
    tip: "Move forward after the body serve: the floater lands short and you want to take it early.",
    mistake:
      "Waiting behind the baseline for the weak return and letting it drop: you lose the time you earned.",
    goals: ["weak-side"],
    sources: ["sportplan"],
  },
  {
    id: "approach",
    name: "Serve + 1 Approach (Net Rush)",
    summary:
      "Force a short reply with the serve, approach deep off the +1 and close the net.",
    targets: ["wide", "t"],
    serveNote: "Wide or T, whichever forces the most defensive return.",
    returnTendency: "A floating or short ball landing inside the baseline.",
    plusOne:
      "A deep drive or approach to a corner, then split-step at the net and finish with the volley.",
    tip: "Treat the +1 as an approach, not a winner: keep it deep, then hit the volley short and angled.",
    mistake:
      "Approaching off a deep return, or hitting the approach short: both leave you passed.",
    goals: ["approach"],
    sources: ["annacone", "zink"],
  },
  {
    id: "kick-forehand",
    name: "Second-Serve Kick + Forehand “+1”",
    summary:
      "A high kick to their backhand buys time to run around and take the +1 on your forehand.",
    targets: ["t", "wide", "body"],
    serveNote:
      "High-kicking second serve to the backhand (or body), with a planned target, not hope.",
    returnTendency:
      "Higher, slower return because of the kick bounce and spin.",
    plusOne:
      "Run around or step in to hit a forehand into their weaker side or the open court.",
    tip: "Kick with net clearance and depth: high over the net, landing deep in the box, to the backhand.",
    mistake:
      "A flat second serve “hit with hope”: no plan, no margin, and no time to set up the +1.",
    goals: ["weak-side", "open-court"],
    sources: ["sportplan", "annacone"],
  },
];

export const patternById = (id: PatternId) =>
  PATTERNS.find((p) => p.id === id)!;

/** Text search over name, summary and the copy fields. */
export function filterPatterns(
  q: string,
  target: ServeTarget | "all",
  goal: Goal | "all",
): Pattern[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return PATTERNS.filter((p) => {
    if (target !== "all" && !p.targets.includes(target)) return false;
    if (goal !== "all" && !p.goals.includes(goal)) return false;
    const text = [
      p.name,
      p.summary,
      p.serveNote,
      p.returnTendency,
      p.plusOne,
      p.tip,
      ...p.goals.map((g) => GOAL_LABEL[g]),
    ]
      .join(" ")
      .toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

// ── Geometry ─────────────────────────────────────────────────────────────────

const L = COURT.halfLength;
const HW = COURT.halfSinglesWidth;
const SL = COURT.serviceLineDepth;

export interface Zone {
  c: Vec2;
  rx: number;
  ry: number;
}

export interface Diagram {
  serve: ServeTarget;
  server: Vec2;
  /** Where the returner waits, and where they meet the serve. */
  returnerStart: Vec2;
  returnerContact: Vec2;
  bounce: Vec2;
  /** The expected return zone on the server's half. */
  returnZone: Zone;
  /** The +1 target on the returner's half. */
  plusOne: Vec2;
  /** Where the returner is heading after the return (shown when it matters). */
  returnerRecovery: Vec2 | null;
  /** Approach: where the server closes in to volley. */
  serverNet: Vec2 | null;
  /** Which corner the +1 goes to, named from the returner’s side. */
  plusOneSide: string;
}

/** The serve this pattern draws for this court and returner hand (the kick goes to the backhand). */
export function serveFor(p: Pattern, court: Court, hand: Hand): ServeTarget {
  if (p.id !== "kick-forehand") return p.targets[0]!;
  // Wide is on the left of the deuce box (screen), right of the ad box; a right-hander's backhand is on screen right.
  const wideSign = court === "deuce" ? -1 : 1;
  const backhandSign = hand === "right" ? 1 : -1;
  return wideSign === backhandSign ? "wide" : "t";
}

/** Name a far-half x position by the returner’s corner: their deuce corner is screen left. */
const corner = (x: number) => (x < 0 ? "deuce corner" : "ad corner");

export function diagram(p: Pattern, court: Court, hand: Hand): Diagram {
  const f = court === "deuce" ? 1 : -1; // flips court-based x
  const w = hand === "right" ? 1 : -1; // returner's backhand side (screen)
  const serve = serveFor(p, court, hand);
  const server = { x: f * 0.8, y: -(L + 0.3) };
  const returnerStart = { x: -f * 2.9, y: L + 0.6 };
  const y = SL - 0.7;
  const bounce =
    serve === "wide"
      ? { x: -f * (HW - 0.4), y }
      : serve === "t"
        ? { x: -f * 0.35, y }
        : { x: -f * 2.3, y: SL - 0.9 };
  const returnerContact =
    serve === "wide"
      ? { x: -f * (HW + 1.3), y: L + 0.4 }
      : serve === "t"
        ? { x: -f * 0.7, y: L + 0.5 }
        : { x: -f * 2.4, y: L + 0.2 };
  const deep = (x: number) => ({ x, y: L - 1.6 });
  let returnZone: Zone = { c: { x: f * 1.6, y: -(L - 2.2) }, rx: 1.9, ry: 1.6 };
  let plusOne = deep(f * (HW - 0.9));
  let returnerRecovery: Vec2 | null = null;
  let serverNet: Vec2 | null = null;
  switch (p.id) {
    case "big-v":
      break;
    case "wide-wrong-foot":
      returnZone = { c: { x: f * 2.1, y: -(L - 2.0) }, rx: 1.7, ry: 1.5 };
      returnerRecovery = { x: -f * 0.6, y: L + 0.4 };
      plusOne = deep(-f * (HW - 1.0));
      break;
    case "t-weak-side":
      returnZone = { c: { x: -f * 1.3, y: -(L - 3.6) }, rx: 1.7, ry: 1.4 };
      plusOne = deep(w * (HW - 1.0));
      break;
    case "t-open-side":
      returnZone = { c: { x: f * 2.0, y: -(L - 2.5) }, rx: 1.7, ry: 1.5 };
      plusOne = deep(-f * (HW - 0.9));
      break;
    case "body-weak-side":
      returnZone = { c: { x: f * 0.3, y: -(L - 4.3) }, rx: 1.6, ry: 1.4 };
      plusOne = { x: w * (HW - 1.2), y: L - 2.0 };
      break;
    case "approach":
      returnZone = { c: { x: f * 1.9, y: -(SL + 1.3) }, rx: 1.5, ry: 1.2 };
      plusOne = { x: w * (HW - 1.0), y: L - 1.3 };
      serverNet = { x: w * 1.1, y: -2.4 };
      break;
    case "kick-forehand":
      returnZone = { c: { x: f * 1.9, y: -(L - 2.8) }, rx: 1.7, ry: 1.5 };
      plusOne = deep(w * (HW - 1.0));
      break;
  }
  return {
    serve,
    server,
    returnerStart,
    returnerContact,
    bounce,
    returnZone,
    plusOne,
    returnerRecovery,
    serverNet,
    plusOneSide: corner(plusOne.x),
  };
}
