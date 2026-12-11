import { useMemo, useState } from 'react';
import type { AppView } from '../appTypes';
import { categoryStats, TRAINER_LABEL, type TrainerId } from '../engine/drills/tracker';
import { planToMarkdown, practicePlan } from '../engine/practicePlan';
import { MANUAL_TAGS, TAGS, focusCues, sessionStats, tagCounts, toMarkdown, type TagId } from '../engine/rally/sessionLog';
import { drillLog, useDrillLog } from './drills/drillStore';
import { Tracker } from './drills/DrillsView';
import { download, sessionLog, useSessionLog } from './sessionStore';
import { Section } from './ui';

const TRAINERS: TrainerId[] = ['positioning', 'placement', 'selection'];

/** Progress: focus cues, the on-court practice plan, accuracy per trainer, your habits, and notes. */
export function LogView({ onView }: { onView?: (v: AppView) => void }) {
  const entries = useSessionLog();
  const drills = useDrillLog();
  const areas = useMemo(() => Object.fromEntries(TRAINERS.map((t) => [t, categoryStats(drills, t)])) as Record<TrainerId, ReturnType<typeof categoryStats>>, [drills]);
  const plan = useMemo(() => practicePlan(entries, areas), [entries, areas]);
  const [copied, setCopied] = useState(false);
  const stats = sessionStats(entries);
  const cues = focusCues(entries);
  const counts = tagCounts(entries);
  const mistakes = counts.filter((c) => TAGS[c.tag].kind === 'mistake');
  const strengths = counts.filter((c) => TAGS[c.tag].kind === 'strength');
  const [text, setText] = useState('');
  const [tags, setTags] = useState<TagId[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);

  const addNote = () => {
    if (!text.trim() && !tags.length) return;
    sessionLog.append({ kind: 'note', at: new Date().toISOString(), text: text.trim(), tags });
    setText('');
    setTags([]);
  };
  const stamp = new Date().toISOString().slice(0, 10);

  return (
    <main className="grid min-h-0 flex-1 grid-cols-1 gap-4 p-3 sm:p-4 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
      <aside className="min-w-0 min-h-0 overflow-y-auto rounded-xl border border-white/10 bg-white/[0.03] p-4">
        <div className="flex flex-col gap-5">
          <Section title="Focus cues for your next hit">
            {cues.length ? (
              <ol className="flex flex-col gap-2">
                {cues.map((c, i) => (
                  <li key={c.tag} className="rounded-lg border border-lime-300/25 bg-lime-300/[0.05] p-2.5 text-sm text-slate-100">
                    <span className="mr-1.5 font-mono font-semibold text-lime-300">{i + 1}.</span>
                    {c.cue}
                    <div className="mt-1 text-[11px] text-slate-400">
                      From: {TAGS[c.tag].label} ({c.count}× recently)
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="text-sm text-slate-400">
                <p>Play some points in Match (or add notes) and your top habits to fix will appear here.</p>
                {onView && (
                  <button type="button" onClick={() => onView('play')} className="mt-2 rounded-lg bg-lime-300 px-3 py-1.5 text-sm font-semibold text-[var(--on-accent,#0b1411)]">
                    Play a point ▸
                  </button>
                )}
              </div>
            )}
          </Section>

          <Section title="This log">
            <div className="grid grid-cols-3 gap-2 text-center">
              <Stat label="Points" value={stats.points ? `${stats.won}/${stats.points}` : '—'} hint="won / played" />
              <Stat label="Footwork" value={stats.footwork ?? '—'} hint="score /100" />
              <Stat label="Shot choice" value={stats.shots ?? '—'} hint="score /100" />
            </div>
          </Section>

          <Section title="Add a note">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              placeholder="What did you notice? e.g. kept backing up on high balls to my backhand"
              className="w-full rounded-lg border border-white/15 bg-black/30 p-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-lime-300/60 focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Tags">
              {MANUAL_TAGS.map((t) => {
                const on = tags.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setTags((ts) => (on ? ts.filter((x) => x !== t) : [...ts, t]))}
                    className={`rounded-full border px-3 py-1.5 text-xs lg:px-2 lg:py-0.5 lg:text-[11px] ${on ? 'border-lime-300/70 bg-lime-300/15 text-white' : 'border-white/15 text-slate-300 hover:bg-white/5'}`}
                  >
                    {TAGS[t].label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={addNote}
              disabled={!text.trim() && !tags.length}
              className="mt-2 w-full rounded-lg bg-lime-300 px-3 py-2 text-sm font-semibold text-[var(--on-accent,#0b1411)] hover:bg-lime-200 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-slate-500"
            >
              Save note
            </button>
          </Section>

          <Section title="Export">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => download(`shotclearance-log-${stamp}.md`, toMarkdown(entries), 'text/markdown')}
                className="flex-1 rounded-lg border border-white/20 px-3 py-2.5 text-xs text-slate-200 hover:bg-white/10 lg:py-1.5"
              >
                Markdown
              </button>
              <button
                type="button"
                onClick={() => download(`shotclearance-log-${stamp}.json`, JSON.stringify(entries, null, 2), 'application/json')}
                className="flex-1 rounded-lg border border-white/20 px-3 py-2.5 text-xs text-slate-200 hover:bg-white/10 lg:py-1.5"
              >
                JSON
              </button>
              {confirmClear ? (
                <button
                  type="button"
                  onClick={() => {
                    sessionLog.clear();
                    setConfirmClear(false);
                  }}
                  className="flex-1 rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Really clear?
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  disabled={!entries.length}
                  className="flex-1 rounded-lg border border-rose-400/40 px-3 py-1.5 text-xs text-rose-200 hover:bg-rose-400/10 disabled:opacity-40"
                >
                  Clear log
                </button>
              )}
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500">Saved in this browser only (localStorage).</p>
          </Section>
        </div>
      </aside>

      <section className="min-w-0 min-h-0 overflow-y-auto rounded-xl border border-white/10 bg-white/[0.03] p-4">
        <div className="flex flex-col gap-5">
          <Section
            title={`Practice plan for court · about ${plan.minutes} min`}
            aside={
              <span className="flex gap-2">
                <button
                  type="button"
                  className="text-[11px] text-lime-200 hover:underline"
                  onClick={() => {
                    navigator.clipboard?.writeText(planToMarkdown(plan)).then(() => setCopied(true), () => setCopied(false));
                    window.setTimeout(() => setCopied(false), 1500);
                  }}
                >
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button type="button" className="text-[11px] text-lime-200 hover:underline" onClick={() => download(`practice-plan-${stamp}.md`, planToMarkdown(plan), 'text/markdown')}>
                  Download
                </button>
              </span>
            }
          >
            {plan.generic && <p className="mb-2 text-xs text-slate-400">A general plan for now: it picks drills for your habits and weakest trainer areas once you've played some points and drills.</p>}
            <ol className="grid gap-2 md:grid-cols-2">
              {plan.drills.map((d, i) => (
                <li key={d.id} className="rounded-lg border border-white/10 bg-black/20 p-2.5 text-xs text-slate-300">
                  <div className="text-sm font-semibold text-white">
                    {i + 1}. {d.name} <span className="text-xs font-normal text-slate-500">· {d.minutes} min</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-lime-200/80">{d.why}</div>
                  <div className="mt-1"><b className="text-slate-200">Setup:</b> {d.setup}</div>
                  <div><b className="text-slate-200">Reps:</b> {d.reps}</div>
                  <div><b className="text-slate-200">Cue:</b> {d.cue}</div>
                </li>
              ))}
            </ol>
          </Section>

          <Section title="Trainer accuracy (Go = 1, Risky = ½, last 12 per area)">
            <div className="grid gap-4 md:grid-cols-3">
              {TRAINERS.map((t) => (
                <div key={t}>
                  <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-300">
                    {TRAINER_LABEL[t]}
                    {drills.some((a) => a.trainer === t) && (
                      <button
                        type="button"
                        className="text-[11px] font-normal text-slate-500 hover:text-slate-300"
                        onClick={() => window.confirm(`Clear your ${TRAINER_LABEL[t]} accuracy history?`) && drillLog.clear(t)}
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  <Tracker stats={areas[t]} />
                </div>
              ))}
            </div>
          </Section>

          <Section title="Habits (last 40 points and notes)">
            {mistakes.length || strengths.length ? (
              <div className="grid gap-4 md:grid-cols-2">
                <HabitBars title="To fix" items={mistakes} colour="#fb923c" />
                <HabitBars title="Working well" items={strengths} colour="#4ade80" />
              </div>
            ) : (
              <p className="text-sm text-slate-400">No habits yet.</p>
            )}
          </Section>

          <Section title={`Log (${entries.length})`}>
            <ol className="flex flex-col gap-1.5">
              {[...entries].reverse().slice(0, 150).map((e) => (
                <li key={e.at} className="group flex items-start justify-between gap-2 rounded-lg bg-black/20 p-2 text-xs">
                  <div className="min-w-0">
                    <div className="text-slate-400">
                      {new Date(e.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      {e.kind === 'point' && (
                        <>
                          {' '}
                          · <b className={e.won ? 'text-lime-200' : 'text-rose-300'}>{e.won ? 'Won' : 'Lost'}</b> · {e.score} · vs {e.opponent}
                        </>
                      )}
                      {e.kind === 'note' && <b className="text-sky-200"> · Note</b>}
                    </div>
                    <div className="mt-0.5 text-slate-200">{e.kind === 'point' ? e.how : e.text}</div>
                    {e.tags.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {e.tags.map((t) => (
                          <span
                            key={t}
                            className={`rounded-full px-1.5 py-px text-[10.5px] ${TAGS[t].kind === 'mistake' ? 'bg-orange-400/15 text-orange-200' : 'bg-emerald-400/15 text-emerald-200'}`}
                          >
                            {TAGS[t].label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => sessionLog.remove(e.at)}
                    aria-label="Delete entry"
                    className="shrink-0 rounded px-1.5 text-slate-500 opacity-60 hover:bg-white/10 hover:text-slate-200 group-hover:opacity-100"
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ol>
            {!entries.length && <p className="text-sm text-slate-400">Every point you finish in Match is logged here automatically.</p>}
          </Section>
        </div>
      </section>
    </main>
  );
}

function Stat({ label, value, hint }: { label: string; value: string | number; hint: string }) {
  return (
    <div className="rounded-lg bg-black/20 p-2">
      <div className="text-[11px] text-slate-400">{label}</div>
      <div className="font-mono text-xl font-semibold text-white">{value}</div>
      <div className="text-[10.5px] text-slate-500">{hint}</div>
    </div>
  );
}

/** One-hue horizontal bars: how often each habit shows up. */
function HabitBars({ title, items, colour }: { title: string; items: { tag: TagId; count: number; share: number }[]; colour: string }) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <div>
      <h3 className="mb-1.5 text-xs font-semibold text-slate-300">{title}</h3>
      {items.length ? (
        <ul className="flex flex-col gap-1.5">
          {items.map((i) => (
            <li key={i.tag} className="text-xs" title={`${i.count} times · ${Math.round(i.share * 100)}% of recent entries`}>
              <div className="flex justify-between text-slate-300">
                <span>{TAGS[i.tag].label}</span>
                <span className="font-mono text-slate-400">{i.count}</span>
              </div>
              <div className="mt-0.5 h-2 rounded-full bg-white/5">
                <div className="h-2 rounded-full" style={{ width: `${(100 * i.count) / max}%`, background: colour }} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-slate-500">None yet.</p>
      )}
    </div>
  );
}
