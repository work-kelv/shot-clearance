# Tactical Tennis Heatmap — Claude Code Build Plan & Prompts

## Datasets & Reference Links

* **Match Charting Project (Shot-by-Shot Rally Data):** [JeffSackmann/tennis_MatchChartingProject](https://github.com/JeffSackmann/tennis_MatchChartingProject)
  * Key files: `charting-m-points-2020s.csv`, `charting-w-points-2020s.csv`, `charting-m-stats-ShotDirOutcomes.csv`, `charting-m-stats-ShotDirection.csv`.
  * Coding standard reference: [Tennis Abstract Match Charting Meta](http://www.tennisabstract.com/charting/meta.html).
* **Point-by-Point & Match Archive (Serve Speeds & Context):** [Aneeshers/tennis-sackmann-archive](https://github.com/Aneeshers/tennis-sackmann-archive) (also on [Hugging Face](https://huggingface.co/datasets/Aneeshers/tennis-sackmann-archive)).
  * Key folder: `slam_pointbypoint/` (2011–2024 Grand Slam point logs including `Speed_KMH` and rally lengths).
* **Public Domain Strategy Classics:**
  * [*The Art of Lawn Tennis* by Bill Tilden (1922) on Internet Archive](https://archive.org/details/artoflawntennis01tild)
  * [InfoBooks Free Tennis PDF Collection](https://infobooks.org/free-pdf-books/sports/tennis/)
* **Tactical Directionals Framework:** [Match Tough Tennis — Wardlaw Directionals](http://www.matchtoughtennis.com/mtt_tactics_WardlawDirectionals.html)
* **License Note:** Sackmann datasets are distributed under **CC BY-NC-SA 4.0** (attribution required, non-commercial use only).

---

## v0.1 — Interactive Court & Tactical Heatmap Core

**Goal:** Scaffold a clean local web app in VS Code (React + TypeScript + Vite + Tailwind/Canvas or SVG) with draggable player positions, shot type selector, risk mode toggle, and color-coded landing target heatmap.

**Claude Code Prompt (v0.1):**
> Build v0.1 of an interactive **Tactical Tennis Heatmap Sandbox** using React, TypeScript, and Vite.
>
> **Court & Player Controls:**
> 1. Render a top-down singles tennis court (`8.23m` wide, `11.885m` per half-court from net to baseline, `6.40m` service line depth) divided into a target landing grid on the opponent's half (e.g., `18` columns × `24` rows).
> 2. Allow clicking or dragging to place **Hitter (You)** anywhere on the near half-court and **Opponent** anywhere on the far half-court.
> 3. Add a **Shot Type** selector tailored to my game:
>    - `Semi-Western Forehand (Topspin)`
>    - `Two-Handed Backhand (Topspin)`
>    - `Backhand Slice`
>    - `Approach Shot`
>    - `Volley`
> 4. Add a **Heatmap Mode** toggle:
>    - `High Percentage` (weights net clearance, court margin, and recovery safety)
>    - `Aggressive / Low %` (weights open court distance, angle stress, and winner/forced-error upside)
>    - `Expected Value (EV)` (balances make probability against positional advantage and error risk)
>
> **Scoring & UI:**
> - Compute a score (`0` to `100`) per target cell using court geometry (net height interpolation from `0.914m` center to `1.07m` post, diagonal vs. line distance, opponent distance to target) and shot-specific margin/angle modifiers.
> - Render a smooth color gradient over the opponent's target grid and show a hover/click inspector with exact metrics and a concise 1–2 sentence tactical explanation for why that spot works or fails.
> - Keep code modular under `src/engine/` and `src/components/`.

---

## v0.2 — Incoming Ball Trajectory & Footwork State

**Goal:** Model what arrives at the hitter—speed, spin, spin direction, height, bounce/skid vs. kick, and footwork/contact timing—so the heatmap reacts to incoming pressure.

**Claude Code Prompt (v0.2):**
> Extend the existing tactical tennis heatmap app to **v0.2** by adding incoming ball physics and hitter footwork state.
>
> **Incoming Ball & Footwork Controls:**
> 1. Allow placing an **Incoming Ball Bounce Point** on the hitter's side (plus an optional incoming trajectory vector).
> 2. Add **Incoming Shot Presets** and fine-tunable parameters:
>    - Presets: `Neutral Rally`, `Heavy High Topspin`, `Low Skidding Slice`, `Hard Flat Pace`, `Short Weak Ball`
>    - Underlying parameters: `speedKmh`, `spinRpm`, `spinDirection` (`topspin`, `backspin`, `flat`, `sidespin`), `bounceHeightM`, and `postBounceBehavior` (`kick`, `skid`, `neutral`).
> 3. Add **Hitter Footwork & Timing** controls:
>    - Footwork state: `Balanced / Set`, `Moving Forward`, `Stretched Wide`, `Backpedaling`
>    - Contact timing: `On the Rise`, `At Peak`, `Falling / Late`
> 4. Add a **Recovery Spot Preview** showing where the hitter is likely to recover after hitting a selected target cell, plus a warning if the shot leaves a wide-open passing lane (bisector/angle exposure).
>
> **Tactical Rules to Encode:**
> - Penalize low-margin down-the-line redirects when `Stretched Wide` or `Backpedaling` (reinforcing safe crosscourt/deep recovery).
> - Model two-handed backhand stability on pace vs. higher difficulty on low skidding balls or extreme wide stretches compared to semi-western forehand.
> - Update the target cell inspector to explain how the incoming ball and footwork state affected the rating.

---

## v0.3 — Opponent Archetypes & Match Charting Calibration

**Goal:** Calibrate shot outcome priors using Jeff Sackmann's Match Charting Project (`https://github.com/JeffSackmann/tennis_MatchChartingProject`) and add distinct opponent archetypes with discomfort zones.

**Claude Code Prompt (v0.3):**
> Upgrade the heatmap engine to **v0.3** by adding opponent archetypes and a data-calibration pipeline using the Match Charting Project (`https://github.com/JeffSackmann/tennis_MatchChartingProject`).
>
> **1. Data Calibration Script (`scripts/calibrate_priors.py` or Node script):**
> - Parse `charting-m-points-2020s.csv` / `charting-w-points-2020s.csv` (and/or `charting-m-stats-ShotDirOutcomes.csv`) following the Match Charting encoding rules (`http://www.tennisabstract.com/charting/meta.html`).
> - Extract empirical directional and outcome tendencies (winner vs. forced error vs. unforced error rates by shot type and direction: crosscourt, middle, down-the-line).
> - Output a compact `src/data/mcp_priors.json` file with a configurable `skillCalibrationFactor` (defaulting to an intermediate/recreational error & consistency profile rather than pro-level precision).
>
> **2. Opponent Archetypes:**
> - Add selectable opponent profiles: `Heavy Baserunner`, `Flat Counterpuncher`, `Net Rusher`, and `Consistent Pusher`.
> - Give each archetype strike-zone preferences (e.g., dislikes high heavy topspin to backhand, or struggles with low skidding balls / short angles) and movement speed ratings that adjust target cell scores and explanations.

---

## v0.4 — Return-of-Serve, Net Approach & Session Reflection Log

**Goal:** Add dedicated practice scenarios for serve returns and approach-to-volley transitions, plus a lightweight session log to track habits and on-court focus cues.

**Claude Code Prompt (v0.4):**
> Expand the app to **v0.4** with focused tactical scenario modes for **Return of Serve** and **Approach & Volley**, plus a **Tactical Reflection Log**.
>
> **1. Scenario Modes:**
> - **Rally Mode** (default sandbox from v0.2/v0.3)
> - **Return of Serve Mode**: Configure serve type (`1st Serve Wide`, `1st Serve Body`, `1st Serve Down the T`, `2nd Serve Kick/Slice`), incoming pace (optionally referencing serve speed ranges from `https://github.com/Aneeshers/tennis-sackmann-archive` in `slam_pointbypoint/`), and returner depth. Highlight high-margin block/deep-middle returns under pace vs. aggressive targets on second serves.
> - **Approach & Volley Mode**: Place the hitter stepping in on a short/mid-court ball, show optimal approach targets and resulting opponent passing-lane risk, and allow switching to **At-Net Volley** view to evaluate first-volley placement (`deep`, `short angle`, `middle/body`).
>
> **2. Session Reflection & Focus Cues:**
> - Let the user log short notes or tag common mistakes noticed while testing scenarios (e.g., *"Forced DTL when stretched wide"*, *"Rushed net without depth"*).
> - Persist logs in `localStorage` (with JSON/Markdown export) and generate 2–3 concise on-court focus cues for the next hitting session.