/**
 * "Stay in the rally or go for the winner": the traffic-light court zones, ball-position scenarios,
 * the four green lights and the rule of thumb that turns them into a verdict, plus direction rules.
 *
 * Coordinates are metres, net at y = 0, you at the bottom (y < 0), the opponent at the top.
 */
import { COURT, type Vec2 } from "./courtGeometry";

export type Zone = "red" | "yellow" | "green";
export type Verdict = "defend" | "build" | "attack";
export type Light = "position" | "height" | "balance" | "opponent";
export type Lights = Record<Light, boolean>;
export type Direction = "cross" | "middle" | "line" | "open";
export type ScenarioId =
  | "stretched-wide"
  | "deep-heavy"
  | "neutral-cross"
  | "short-high"
  | "short-low"
  | "opp-out";

const L = COURT.halfLength;
const HW = COURT.halfSinglesWidth;
const HD = COURT.halfDoublesWidth;
const FT = 0.3048;

/** Zone depths behind your baseline: yellow runs from just inside it to 3 ft back; red is deeper or outside the doubles sideline. */
export const YELLOW_BACK = 3 * FT;
export const YELLOW_IN = 0.5;

export function zoneAt(p: Vec2): Zone {
  if (Math.abs(p.x) > HD || p.y < -(L + YELLOW_BACK)) return "red";
  if (p.y < -(L - YELLOW_IN)) return "yellow";
  return "green";
}

export const ZONE_INFO: Record<
  Zone,
  { name: string; where: string; goal: string; shots: string }
> = {
  red: {
    name: "Red: Defend",
    where: "3+ ft behind the baseline, stretched wide, or hitting off balance.",
    goal: "Buy recovery time and get the point back to neutral.",
    shots:
      "High net clearance (4–6 ft), heavy topspin or a deep slice, through the middle or deep cross-court.",
  },
  yellow: {
    name: "Yellow: Rally & build",
    where: "On the baseline or 1–3 ft behind it, in a balanced stance.",
    goal: "Apply pressure without giving away free errors.",
    shots:
      "Deep cross-court (lowest part of the net, longest diagonal) with 3–5 ft of clearance; probe the weaker wing.",
  },
  green: {
    name: "Green: Attack / finish",
    where: "Inside the baseline on a short ball, balanced and moving forward.",
    goal: "Take time away: force an error or hit a clean winner.",
    shots:
      "Drive into the open court, change direction down the line, or approach and follow it to the net.",
  },
};

export const VERDICT_LABEL: Record<Verdict, string> = {
  defend: "STAY IN RALLY (Defend)",
  build: "BUILD PRESSURE (Neutral)",
  attack: "PULL THE TRIGGER (Attack / Winner)",
};
export const VERDICT_SHORT: Record<Verdict, string> = {
  defend: "Stay in rally",
  build: "Build pressure",
  attack: "Pull the trigger",
};
export const VERDICT_ZONE: Record<Verdict, Zone> = {
  defend: "red",
  build: "yellow",
  attack: "green",
};

export const LIGHT_ORDER: Light[] = [
  "position",
  "height",
  "balance",
  "opponent",
];
export const LIGHTS: Record<
  Light,
  { label: string; question: string; on: string; off: string }
> = {
  position: {
    label: "Your court position",
    question:
      "Are you inside the baseline, stepping in rather than falling back?",
    on: "Inside the baseline",
    off: "Behind the baseline",
  },
  height: {
    label: "Ball contact height",
    question:
      "Is the contact above net height, so you can hit down into the court?",
    on: "Above the net",
    off: "Below the net",
  },
  balance: {
    label: "Your balance",
    question:
      "Are your feet set and your weight moving forward, not lunging or leaning back?",
    on: "Set, moving forward",
    off: "Lunging / leaning back",
  },
  opponent: {
    label: "Opponent position",
    question:
      "Have you already pulled them wide, pinned them deep or caught them leaning?",
    on: "Out of position",
    off: "Balanced, in the middle",
  },
};

export const countLights = (l: Lights) =>
  LIGHT_ORDER.filter((k) => l[k]).length;

/** The rule of thumb: 0–1 green lights stay in the rally, 2 is controlled aggression, 3–4 pull the trigger. */
export function verdictFor(l: Lights): Verdict {
  const n = countLights(l);
  return n <= 1 ? "defend" : n === 2 ? "build" : "attack";
}

export const VERDICT_ADVICE: Record<Verdict, string> = {
  defend:
    "Stay in the rally: high margin, deep cross-court or through the middle.",
  build:
    "Controlled aggression: aim at big targets 3–4 ft inside the lines, with heavy pace or spin to force a weaker reply. Don’t paint lines.",
  attack:
    "Pull the trigger: attack the open corner, change direction down the line, or finish at the net.",
};

/** What to fix first when the verdict is not "attack": the first missing light, in the order players can usually change it. */
export function missingTip(l: Lights): string | null {
  if (!l.position)
    return "Not inside the court yet: move forward to the ball before you think about finishing.";
  if (!l.height)
    return "Contact below the net: you have to lift it, so a flat winner is low percentage. Drive it deep or slice the approach.";
  if (!l.balance)
    return "Off balance: play a big, safe target and recover; go for it on the next, easier ball.";
  if (!l.opponent)
    return "Opponent is in position: hit with pace and depth to a big target and make them move first.";
  return null;
}

export interface Scenario {
  id: ScenarioId;
  name: string;
  /** Where you make contact. */
  ball: Vec2;
  opponent: Vec2;
  /** Where the recommended shot goes. */
  target: Vec2;
  lights: Lights;
  direction: Direction;
  why: string;
  aim: string;
  spin: string;
  trap: string;
}

export const SCENARIOS: Scenario[] = [
  {
    id: "stretched-wide",
    name: "Stretched Wide Deep",
    ball: { x: -(HD + 0.9), y: -(L + 2.1) },
    opponent: { x: 1.0, y: L - 0.6 },
    target: { x: 1.8, y: L - 1.7 },
    lights: { position: false, height: false, balance: false, opponent: false },
    direction: "cross",
    why: "You’re deep and outside the doubles alley, on the run, with a low contact. Down the line means the higher part of the net over a shorter court while you’re moving sideways: the lowest-percentage shot available.",
    aim: "Deep cross-court or high through the middle, landing past the service line.",
    spin: "Heavy topspin 4–6 ft over the net, or a deep defensive slice that stays low.",
    trap: "Going for the down-the-line winner from here. If it isn’t a clean winner you’ve left the whole court open.",
  },
  {
    id: "deep-heavy",
    name: "Deep Heavy Ball",
    ball: { x: 1.6, y: -(L + 1.6) },
    opponent: { x: -0.4, y: L - 0.2 },
    target: { x: 0.3, y: L - 1.8 },
    lights: { position: false, height: true, balance: false, opponent: false },
    direction: "middle",
    why: "A heavy, deep ball pushes you back and gets you leaning. The contact may be high, but you’re behind the baseline and hitting off the back foot: only one light is green.",
    aim: "High and deep through the middle to take away their angles, or back cross-court.",
    spin: "Heavy topspin with 4–6 ft of clearance; aim higher and use more spin from deep.",
    trap: "Flattening it out from behind the baseline. Defend first; get back to the baseline on the next ball.",
  },
  {
    id: "neutral-cross",
    name: "Neutral Baseline Cross-Court",
    ball: { x: -2.6, y: -(L + 0.4) },
    opponent: { x: 2.2, y: L + 0.4 },
    target: { x: 2.5, y: L - 1.6 },
    lights: { position: false, height: true, balance: true, opponent: false },
    direction: "cross",
    why: "Balanced on the baseline with a comfortable height, but neither of you is in trouble. Cross-court goes over the lowest part of the net and along the longest diagonal, so you can hit hard with margin.",
    aim: "Deep cross-court, 3–4 ft inside the lines, to the weaker wing when you can.",
    spin: "Topspin with 3–5 ft of clearance, aiming for depth past the service line.",
    trap: "Changing direction down the line off a good cross-court ball “to make something happen”. Be patient and wait for a shorter ball.",
  },
  {
    id: "short-high",
    name: "Short Ball Above Net",
    ball: { x: 0.9, y: -(L - 3.6) },
    opponent: { x: 1.6, y: L + 0.6 },
    target: { x: -(HW - 0.8), y: L - 1.5 },
    lights: { position: true, height: true, balance: true, opponent: false },
    direction: "open",
    why: "Inside the baseline, above the net, balanced and moving in: you can hit down into the court. Three green lights.",
    aim: "The open corner or down the line, then close in behind it.",
    spin: "Flatter drive with a little topspin, hitting through the ball; less spin inside the court.",
    trap: "Letting it drop to below the net or backing up to hit it. Move up and take it early, at the top of the bounce.",
  },
  {
    id: "short-low",
    name: "Short Ball Below Net",
    ball: { x: -1.2, y: -(L - 4.6) },
    opponent: { x: -0.2, y: L + 0.4 },
    target: { x: -(HW - 1.0), y: L - 1.2 },
    lights: { position: true, height: false, balance: true, opponent: false },
    direction: "line",
    why: "You’re inside the court, but the ball is below the net: you have to lift it, so a flat winner has very little margin. Two green lights: be aggressive, not final.",
    aim: "A deep approach down the line to a big target, then follow it in to cover the line.",
    spin: "Low skidding slice approach, or topspin drive with net clearance; finish with the volley.",
    trap: "Trying to flatten a winner off a low ball. Most of them go into the net.",
  },
  {
    id: "opp-out",
    name: "Opponent Out of Position",
    ball: { x: 0.4, y: -(L - 1.4) },
    opponent: { x: -(HD + 0.6), y: L + 0.9 },
    target: { x: HW - 0.9, y: L - 2.0 },
    lights: { position: true, height: true, balance: true, opponent: true },
    direction: "open",
    why: "You’ve already pulled them off the court and you’re balanced inside the baseline with a good height. All four lights are green.",
    aim: "The open court, a safe distance inside the line: the space wins it, not the line.",
    spin: "Drive with pace and some topspin; hit away from them, not to where they’re recovering.",
    trap: "Aiming too close to the line, or hitting back to where they are. Big target, open court.",
  },
];

export const scenarioById = (id: ScenarioId) =>
  SCENARIOS.find((s) => s.id === id)!;

export const DIRECTION_RULES = [
  {
    id: "cross" as const,
    title: "Keep it cross-court (stay in the rally)",
    when: "When they hit a wide or angled ball to you, or when you’re behind the baseline.",
    why: "Going down the line from a wide, defensive spot means clearing the higher side of the net over a shorter court while running sideways.",
  },
  {
    id: "line" as const,
    title: "Change direction down the line (attack)",
    when: "When they hit a central or short ball and you’re inside the baseline.",
    why: "You’re already near the middle or inside the court, so you have a short path to the open sideline.",
  },
];

/** Which direction rule fits a scenario. */
export const directionRule = (s: Scenario) =>
  s.direction === "cross" || s.direction === "middle" ? "cross" : "line";

export interface Source {
  label: string;
  url: string;
  supports: string;
}

export const SOURCES: Source[] = [
  {
    label:
      "Human Kinetics: Reduce your errors on the court by examining zones (Giampaolo & Levey, Championship Tennis)",
    url: "https://us.humankinetics.com/blogs/excerpt/reduce-your-errors-on-the-court-by-examining-zones",
    supports:
      "Court zones from defence to finishing: from deep behind the baseline get the point back to neutral rather than going for an offensive shot, and elevate with heavy topspin to buy recovery time; close to the net, finish the point. Net-clearance targets: 3–5 ft over the net from the baseline, 2–3 ft from inside the court.",
  },
  {
    label:
      "Human Kinetics: Points of contact and strike zones (Rive & Williams, Tennis Skills & Drills)",
    url: "https://us.humankinetics.com/blogs/excerpt/points-of-contact-and-strike-zones",
    supports:
      "“A player who tries to be aggressive from a defensive position is playing low-percentage tennis.” The attack contact is in front of the body; the defensive contact is beside or behind the back hip, played as a high, heavy shot to get back into the point.",
  },
  {
    label: "USTA: An Introduction to Singles Tactics (Paul Wardlaw)",
    url: "https://www.usta.com/en/home/stay-current/newengland/an-introduction-to-singles-tactics.html",
    supports:
      "Directionals decide whether you keep the ball’s direction or change it. From deep, aim higher with more spin; inside the court, take the ball earlier and redirect it with less spin.",
  },
  {
    label: "Wikipedia: Tennis court (net height)",
    url: "https://en.wikipedia.org/wiki/Tennis_court",
    supports:
      "The net is 3 ft (0.914 m) high at the centre and 3.5 ft (1.07 m) at the posts: the lowest crossing point is the middle of the court, the line a cross-court ball travels over.",
  },
];
