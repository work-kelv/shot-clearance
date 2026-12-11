/**
 * Return of serve positioning guide: 3 server positions × 9 returner positions (3 depths × 3 lateral
 * biases), with the copy for each, illustrative serve-direction tendencies per server position, and
 * the court geometry to draw them. Deuce court by default; the ad court mirrors x.
 *
 * Coordinates are metres, net at y = 0, returner at y < 0, server at y > 0, x to the right as seen
 * by the returner. In the deuce court the serve lands in the box on the returner's right (x > 0).
 */
import { COURT, type Vec2 } from './courtGeometry';

export type ServerPos = 'close-t' | 'middle' | 'edge';
export type ReturnDepth = 'inside' | 'near' | 'deep';
export type ReturnLane = 'wide' | 'center' | 't';
export type CourtSide = 'deuce' | 'ad';
export type ServeKind = 'wide' | 'body' | 't';
export type ReturnId = `${ReturnDepth}-${ReturnLane}`;

export const SERVER_ORDER: ServerPos[] = ['close-t', 'middle', 'edge'];
export const DEPTH_ORDER: ReturnDepth[] = ['inside', 'near', 'deep'];
export const LANE_ORDER: ReturnLane[] = ['wide', 'center', 't'];

export const SERVER_LABEL: Record<ServerPos, string> = { 'close-t': 'Close to T', middle: 'In the Middle', edge: 'Far to the Edge' };
/** For sentences: "a server close to the T". */
export const SERVER_PHRASE: Record<ServerPos, string> = { 'close-t': 'close to the T', middle: 'in the middle', edge: 'far to the edge' };
export const DEPTH_LABEL: Record<ReturnDepth, string> = { inside: 'Inside / On Baseline', near: 'Near Baseline', deep: 'Deep Behind Baseline' };
export const DEPTH_STYLE: Record<ReturnDepth, string> = {
  inside: 'SABR / Jordan Thompson style',
  near: 'Novak Djokovic / Andy Murray style',
  deep: 'Daniil Medvedev / Alexander Zverev style',
};
export const LANE_LABEL: Record<ReturnLane, string> = { wide: 'Wide / Sideline Bias', center: 'Center Bias', t: 'T / Middle Bias' };
export const SERVE_LABEL: Record<ServeKind, string> = { wide: 'Wide', body: 'Body', t: 'T' };

export interface ServerSpec {
  /** One line on how serves from here tend to go. */
  tendency: string;
  /** Illustrative share of serves to each target (sums to 1). */
  mix: Record<ServeKind, number>;
  /** The serves most likely from here, by name. */
  likely: string[];
  /** Server's x in the deuce court (server stands left of centre as the returner sees it). */
  x: number;
}

export const SERVERS: Record<ServerPos, ServerSpec> = {
  'close-t': {
    tendency: 'Higher chance of flat T serves, body/jam serves, and middle/T kick or slice; tighter wide angle.',
    mix: { t: 0.45, body: 0.35, wide: 0.2 },
    likely: ['Flat T serve', 'Body / jam serve', 'Middle / T kick or slice'],
    x: -0.45,
  },
  middle: {
    tendency: 'Balanced mix of wide slice/kick, T serves, and body serves with moderate angles.',
    mix: { wide: 0.35, t: 0.35, body: 0.3 },
    likely: ['Wide slice / kick', 'T serve', 'Body serve'],
    x: -2.0,
  },
  edge: {
    tendency: 'Higher chance of sharp wide slice or high-bouncing wide kick, plus body serves aimed at returners shading wide.',
    mix: { wide: 0.5, body: 0.35, t: 0.15 },
    likely: ['Sharp wide slice', 'High-bouncing wide kick', 'Body serve (at returners shading wide)'],
    x: -3.7,
  },
};

export interface ReturnSpec {
  id: ReturnId;
  depth: ReturnDepth;
  lane: ReturnLane;
  advantages: string;
  risks: string;
  /** The "vs. Server" note. */
  vs: string;
  /** Server positions this return position suits best. */
  bestVs: ServerPos[];
}

const R = (depth: ReturnDepth, lane: ReturnLane, advantages: string, risks: string, vs: string, bestVs: ServerPos[]): ReturnSpec => ({
  id: `${depth}-${lane}`,
  depth,
  lane,
  advantages,
  risks,
  vs,
  bestVs,
});

export const RETURNS: ReturnSpec[] = [
  R(
    'inside',
    'wide',
    'Steals time on wide serves before they hook sharply away; sets up quick cross-court angles to pull the server off balance.',
    'Exposed to blistering flat serves or extreme wide angles if your split-step or reaction is even slightly late.',
    'Best when the server is in the middle or far to the edge on second/medium-pace serves and you want to cut off wide slice/kick early.',
    ['middle', 'edge'],
  ),
  R(
    'inside',
    'center',
    "Cuts off bounce and reduces the server's recovery time down the middle; applies immediate offensive pressure.",
    'Can get jammed by hard body serves or surprised by heavy kick serves jumping past your strike zone.',
    'Strong against servers close to the T or in the middle who rely on slow second serves or predictable body/T patterns.',
    ['close-t', 'middle'],
  ),
  R(
    'inside',
    't',
    'Takes T serves early before they kick or skid away, opening fast down-the-line and body redirections.',
    'Leaves extra court to cover if a sharp wide slice pulls you laterally.',
    'Effective when a server close to the T favors middle/T serves and you want to neutralize their best spot immediately.',
    ['close-t'],
  ),
  R(
    'near',
    'wide',
    'Gives enough time to load your legs against wide serves while keeping a neutral-to-aggressive contact point.',
    'A booming flat serve right down the T can still rush your swing path.',
    'Well-suited when the server is far to the edge hitting wide slices or kicks and you want to stay in control of the rally.',
    ['edge'],
  ),
  R(
    'near',
    'center',
    'Balanced home base covering T, body, and wide angles with minimal movement lag in any direction.',
    'Neither extreme—requires sharp anticipation against big first serves or heavy spin.',
    'Reliable default against a server in the middle mixing flat, slice, kick, and body serves.',
    ['middle'],
  ),
  R(
    'near',
    't',
    'Protects the T while staying close enough to step inside the baseline on second serves or softer first serves.',
    'Wide serves require a longer push-off to reach cleanly.',
    'Useful when the server is close to the T or in the middle and you want to crowd the center without over-committing inside the line.',
    ['close-t', 'middle'],
  ),
  R(
    'deep',
    'wide',
    'Buys extra reaction time against huge first serves and lets high-bouncing wide kick serves drop into a comfortable hitting zone.',
    'Cedes court position and invites serve-and-volley approaches or short drop shots.',
    'Strong when the server is far to the edge hitting big wide serves or high kickers.',
    ['edge'],
  ),
  R(
    'deep',
    'center',
    'Maximum time to read ball flight, spin, and pace across the entire service box; great for high-percentage deep returns.',
    'Long recovery distance if the server hits short or approaches the net.',
    'Ideal against big servers in the middle or close to the T when your priority is neutralizing pace and starting neutral rallies.',
    ['middle', 'close-t'],
  ),
  R(
    'deep',
    't',
    'Absorbs heavy T serves without getting jammed, letting you block or drive deep balls back into play.',
    'Wide serves demand covering substantial ground laterally.',
    'Works well against big servers close to the T who pound flat or kick serves through the middle.',
    ['close-t'],
  ),
];

export const returnById = (id: ReturnId): ReturnSpec => RETURNS.find((r) => r.id === id)!;
export const returnName = (r: ReturnSpec) => `${r.depth === 'inside' ? 'Inside' : r.depth === 'near' ? 'Near Baseline' : 'Deep'} + ${LANE_LABEL[r.lane]}`;

export type Fit = 'strong' | 'workable' | 'risky';
export const FIT_LABEL: Record<Fit, string> = { strong: 'Strong fit', workable: 'Workable', risky: 'Risky fit' };

/** How well a return position suits a server position: listed = strong, a neighbouring server spot = workable. */
export function matchupFit(r: ReturnSpec, server: ServerPos): Fit {
  if (r.bestVs.includes(server)) return 'strong';
  const i = SERVER_ORDER.indexOf(server);
  return r.bestVs.some((s) => Math.abs(SERVER_ORDER.indexOf(s) - i) === 1) ? 'workable' : 'risky';
}

/** One line of tactical advice for this return position against this server position. */
export function matchupTip(r: ReturnSpec, server: ServerPos): string {
  const fit = matchupFit(r, server);
  const top = topServe(server);
  const cover = top === 'wide' ? 'the wide serve' : top === 'body' ? 'the body serve' : 'the T';
  if (fit === 'strong') return `Good spot here. Shade to cover ${cover} first (${pct(SERVERS[server].mix[top])} of serves) and step in on anything soft.`;
  const better = RETURNS.filter((x) => matchupFit(x, server) === 'strong' && x.depth === r.depth);
  const alt = better[0] ?? RETURNS.find((x) => matchupFit(x, server) === 'strong')!;
  return `${fit === 'workable' ? 'Usable, but' : 'Mismatch:'} a server ${SERVER_PHRASE[server]} goes ${cover} most (${pct(SERVERS[server].mix[top])}). Better here: ${returnName(alt)}.`;
}

export const topServe = (server: ServerPos): ServeKind =>
  (Object.entries(SERVERS[server].mix) as [ServeKind, number][]).reduce((a, b) => (b[1] > a[1] ? b : a))[0];

const pct = (p: number) => `${Math.round(p * 100)}%`;

// ── Geometry ─────────────────────────────────────────────────────────────────

const L = COURT.halfLength;
const HW = COURT.halfSinglesWidth;
const SL = COURT.serviceLineDepth;

/**
 * Returner spots in the deuce court. Depths follow tracking data: about 0.5 m inside on aggressive
 * second-serve returns, 1–2 m behind for a near-baseline first-serve return, 4–6 m for the deepest
 * returners (see SOURCES). Further back the angles open, so the lanes spread wider.
 */
const DEPTH_Y: Record<ReturnDepth, number> = { inside: -(L - 0.6), near: -(L + 1.4), deep: -(L + 4.5) };
/** Depth of each row, in metres from the baseline (negative = inside), for labels. */
export const DEPTH_M: Record<ReturnDepth, number> = { inside: -0.6, near: 1.4, deep: 4.5 };
const LANE_X: Record<ReturnDepth, Record<ReturnLane, number>> = {
  inside: { wide: 3.6, center: 2.25, t: 0.95 },
  near: { wide: 3.9, center: 2.4, t: 1.0 },
  deep: { wide: 4.6, center: 2.8, t: 1.15 },
};

const flip = (side: CourtSide) => (side === 'ad' ? -1 : 1);

export function returnerAt(r: Pick<ReturnSpec, 'depth' | 'lane'>, side: CourtSide): Vec2 {
  return { x: flip(side) * LANE_X[r.depth][r.lane], y: DEPTH_Y[r.depth] };
}

export function serverAt(server: ServerPos, side: CourtSide): Vec2 {
  return { x: flip(side) * SERVERS[server].x, y: L + 0.25 };
}

/** The service box the serve must land in. */
export function targetBox(side: CourtSide): { x0: number; x1: number; y0: number; y1: number } {
  return side === 'deuce' ? { x0: 0, x1: HW, y0: -SL, y1: 0 } : { x0: -HW, x1: 0, y0: -SL, y1: 0 };
}

export interface ServeLine {
  kind: ServeKind;
  share: number;
  from: Vec2;
  bounce: Vec2;
  /** Where the ball is heading after the bounce (for the faint continuation). */
  after: Vec2;
}

/**
 * The three serve lines from the server: wide and T near the box corners, body aimed at the
 * returner's lateral position (clamped inside the box). The continuation runs ~4.5 m past the bounce.
 */
export function serveLines(server: ServerPos, side: CourtSide, returner: Vec2): ServeLine[] {
  const s = flip(side);
  const from = serverAt(server, side);
  const y = -SL + 0.55;
  // Kept at least a metre from the wide and T targets so the three lines stay distinct.
  const bodyX = Math.min(HW - 1.4, Math.max(1.3, Math.abs(returner.x))) * s;
  const bounces: Record<ServeKind, Vec2> = { wide: { x: s * (HW - 0.35), y }, body: { x: bodyX, y }, t: { x: s * 0.3, y } };
  return (['wide', 'body', 't'] as ServeKind[]).map((kind) => {
    const b = bounces[kind];
    const dx = b.x - from.x;
    const dy = b.y - from.y;
    const len = Math.hypot(dx, dy);
    return { kind, share: SERVERS[server].mix[kind], from, bounce: b, after: { x: b.x + (dx / len) * 4.5, y: b.y + (dy / len) * 4.5 } };
  });
}

// ── Sources ──────────────────────────────────────────────────────────────────

export interface Source {
  label: string;
  url: string;
  /** What it backs up on this page. */
  supports: string;
}

/**
 * Sources for the depths, styles and serve tendencies. The serve mixes per server position are
 * illustrative (coaching consensus on angles); the ATP articles give real direction splits for
 * named players.
 */
export const SOURCES: Source[] = [
  {
    label: 'ATP Tour: Medvedev’s return position (Australian Open 2024)',
    url: 'https://www.atptour.com/en/news/medvedev-australian-open-2024-return-position',
    supports: 'Deep row: Medvedev returning from far behind the baseline.',
  },
  {
    label: 'ATP Tour: Medvedev returning feature (Turin 2023)',
    url: 'https://www.atptour.com/en/news/medvedev-turin-2023-returning-feature',
    supports: 'Deep row: why a deep position buys time against big serves.',
  },
  {
    label: 'Ubitennis: the further Medvedev stands behind the baseline, the more he wins',
    url: 'https://www.ubitennis.net/?p=168746',
    supports: 'Deep row: Hawk-Eye first-serve return depths of 4.5–5.5 m versus a tour sample average of 1.9 m.',
  },
  {
    label: 'Australian Open: Djokovic v Medvedev return positions (Infosys insights)',
    url: 'https://ausopen.com/node/176621',
    supports: 'Near and inside rows: Djokovic took second-serve returns about 0.5 m inside the baseline while Medvedev stood 2 m+ behind.',
  },
  {
    label: 'SBS / AAP: Federer wielding SABR with devastating effect',
    url: 'https://www.sbs.com.au/news/article/federer-wielding-sabr-with-devastating-effect/pgu1ccncg',
    supports: 'Inside row: the SABR, rushing in to take the return early on the rise.',
  },
  {
    label: 'tennis.com: Positioning for a return',
    url: 'https://www.tennis.com/news/articles/positioning-for-a-return',
    supports: 'Return positioning basics: where to stand against different serves and servers.',
  },
  {
    label: 'USTA: Tennis serving rules',
    url: 'https://www.usta.com/en/home/improve/tips-and-instruction/national/tennis-serving-rules.html',
    supports: 'Server position: anywhere behind the baseline between the centre mark and the sideline.',
  },
  {
    label: 'ATP Tour: Alcaraz and Sinner, Infosys ATP Beyond The Numbers (July 2024)',
    url: 'https://www.atptour.com/en/news/alcaraz-sinner-infosys-atp-beyond-the-numbers-july-2024',
    supports: 'Serve tendencies: real deuce-court second-serve splits by direction (wide / body / T).',
  },
  {
    label: 'ATP Tour: Medvedev, Infosys Beyond The Numbers (March 2023)',
    url: 'https://www.atptour.com/en/news/medvedev-infosys-beyond-the-numbers-march-2023',
    supports: 'Serve tendencies: first-serve direction (T versus wide) across the Top 10.',
  },
  {
    label: 'Tennis Abstract: Break point serve tendencies on the ATP Tour',
    url: 'https://www.tennisabstract.com/blog/?p=3348',
    supports: 'Serve tendencies: charted wide / body / T rates, including under pressure.',
  },
];
