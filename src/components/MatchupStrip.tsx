import type { ReactNode } from 'react';
import type { ProfiledRole, Profiles } from '../appTypes';
import {
  BACKHAND_LABEL,
  GRIP_LABEL,
  GRIP_ORDER,
  GRIP_SHORT,
  describeProfile,
  type BackhandStyle,
  type PlayerProfile,
} from '../engine/shotModels';
import { Popover, Segmented } from './ui';

const ROLE_LABEL: Record<ProfiledRole, string> = { hitter: 'You', opponent: 'Opp', opponent2: 'Opp 2' };

/** "RH · Semi-W · 2H" */
export function profileChip(p: PlayerProfile): string {
  return `${p.hand === 'right' ? 'RH' : 'LH'} · ${GRIP_SHORT[p.forehandGrip]} · ${p.backhand === 'two-handed' ? '2H' : '1H'}`;
}

/** You vs opponent(s): one chip each, click to edit hand / grip / backhand. */
export function MatchupStrip({
  roles,
  profiles,
  onProfile,
  labels,
  chipSuffix,
  extra,
}: {
  roles: ProfiledRole[];
  profiles: Profiles;
  onProfile: (role: ProfiledRole, patch: Partial<PlayerProfile>) => void;
  labels?: Partial<Record<ProfiledRole, string>>;
  /** Extra text on a role's chip (e.g. the opponent's style). */
  chipSuffix?: Partial<Record<ProfiledRole, string>>;
  /** Extra controls in a role's popover. */
  extra?: Partial<Record<ProfiledRole, ReactNode>>;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="Matchup">
      {roles.map((role, i) => (
        <div key={role} className="flex items-center gap-1.5">
          {i === 1 && <span className="text-[11px] font-semibold uppercase text-slate-500">vs</span>}
          <Popover
            label={`Edit ${labels?.[role] ?? ROLE_LABEL[role]} strokes`}
            button={
              <span
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-2 text-xs hover:bg-white/10 lg:px-2.5 lg:py-1 ${
                  role === 'hitter' ? 'border-lime-300/50 text-lime-100' : 'border-white/20 text-slate-200'
                }`}
              >
                <span className="font-semibold">{labels?.[role] ?? ROLE_LABEL[role]}</span>
                <span className="font-mono text-[11px] text-slate-300">{profileChip(profiles[role])}</span>
                {chipSuffix?.[role] && <span className="text-[11px] text-amber-200">· {chipSuffix[role]}</span>}
                <span aria-hidden className="text-slate-500">▾</span>
              </span>
            }
          >
            <ProfileEditor role={role} profile={profiles[role]} onChange={(patch) => onProfile(role, patch)} />
            {extra?.[role]}
          </Popover>
        </div>
      ))}
    </div>
  );
}

export function ProfileEditor({
  role,
  profile: p,
  onChange,
}: {
  role: ProfiledRole;
  profile: PlayerProfile;
  onChange: (patch: Partial<PlayerProfile>) => void;
}) {
  return (
    <div className="flex flex-col gap-2 text-left">
      <Segmented
        label="Hand"
        value={p.hand}
        options={[
          { id: 'right', label: 'Right-handed' },
          { id: 'left', label: 'Left-handed' },
        ]}
        onChange={(hand) => onChange({ hand })}
      />
      <Segmented
        label="Forehand grip"
        value={p.forehandGrip}
        options={GRIP_ORDER.map((g) => ({ id: g, label: GRIP_SHORT[g], title: GRIP_LABEL[g] }))}
        onChange={(forehandGrip) => onChange({ forehandGrip })}
      />
      <Segmented
        label="Backhand"
        value={p.backhand}
        options={(Object.keys(BACKHAND_LABEL) as BackhandStyle[]).map((b) => ({ id: b, label: BACKHAND_LABEL[b] }))}
        onChange={(backhand) => onChange({ backhand })}
      />
      <p className="text-[11px] leading-snug text-slate-400">
        {describeProfile(p)}.{' '}
        {role === 'hitter'
          ? 'Your grip and backhand shape your forehand and backhand; your hand sets which way each one swings naturally.'
          : 'Their hand decides which side is their backhand; their grip decides which heights they hate (high balls for one-handers and continental grips, low balls for western grips).'}
      </p>
    </div>
  );
}
