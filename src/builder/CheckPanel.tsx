import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { edit, getState, select, setUI, subscribeStore, toast } from './store';
import * as A from './actions';
import { buildScene } from './engine/scene';
import { lint, score, type Issue } from './engine/lint';
import { contrast, deltaE } from './engine/color';
import { canvasApi, onRuntime, runtime } from './camera';
import { fillNames } from './names';
import { PALETTES } from './styles';
import { Btn } from './ui';
import { Ico } from './icons';

/** Issues for the current map, recomputed shortly after each edit. */
export const useLint = (): Issue[] => {
  const tick = useSyncExternalStore(onRuntime, () => runtime.tick, () => runtime.tick);
  const [issues, setIssues] = useState<Issue[]>([]);
  useEffect(() => {
    // recheck shortly after the document stops changing (no re-render per edit)
    let timer = 0, last: unknown = null;
    const run = () => { const d = getState().doc; if (d) setIssues(lint(d, buildScene(d), runtime.dropped)); };
    const on = () => { const d = getState().doc; if (d === last) return; last = d; clearTimeout(timer); timer = window.setTimeout(run, 400); };
    on();
    const un = subscribeStore(on);
    return () => { un(); clearTimeout(timer); };
  }, []);
  useEffect(() => { const id = window.setTimeout(() => { const d = getState().doc; if (d) setIssues(lint(d, buildScene(d), runtime.dropped)); }, 50); return () => clearTimeout(id); }, [tick]);
  return issues;
};

const mixHex = (a: string, b: string, t: number) => {
  const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return '#' + [0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t).toString(16).padStart(2, '0')).join('');
};

export const applyFix = (issue: Issue) => {
  const f = issue.fix;
  if (!f) return;
  const d0 = getState().doc!;
  switch (f.kind) {
    case 'delete-line': edit('Delete line', (d) => A.deleteLine(d, f.arg as string)); break;
    case 'delete-station': edit('Delete station', (d) => A.deleteStation(d, f.arg as string)); select({ kind: 'none' }); break;
    case 'join': { const [a, b] = f.arg as [string, string]; edit('Join stations', (d) => A.mergeStations(d, a, b)); select({ kind: 'station', id: a }); toast('Joined — now an interchange'); break; }
    case 'continue-line': setUI({ tool: 'line', drawing: f.arg as string, selection: { kind: 'line', id: f.arg as string } }); break;
    case 'generate': window.dispatchEvent(new CustomEvent('builder:generate')); break;
    case 'darken': {
      const l = d0.city.lines.find((x) => x.id === f.arg)!;
      const toward = d0.style.dark ? '#ffffff' : '#000000';
      let c = l.color;
      for (let k = 1; k <= 20 && contrast(c, d0.style.background) < 3.1; k++) c = mixHex(l.color, toward, k * 0.05);
      edit('Line colour', (d) => { const x = d.city.lines.find((y) => y.id === f.arg)!; x.color = c; x.colorDark = c; });
      break;
    }
    case 'recolor': {
      const others = d0.city.lines.filter((x) => x.id !== f.arg).map((x) => x.color);
      const cands = PALETTES.flatMap((p) => p.colors).filter((c) => contrast(c, d0.style.background) >= 3);
      const best = cands.map((c) => ({ c, d: Math.min(...others.map((o) => deltaE(c, o))) })).sort((a, b) => b.d - a.d)[0];
      if (best) edit('Line colour', (d) => { const x = d.city.lines.find((y) => y.id === f.arg)!; x.color = best.c; x.colorDark = best.c; });
      break;
    }
    case 'fill-names':
      edit('Draft names', (d) => {
        d.auto ??= {};
        for (const s of Object.values(d.city.stations)) {
          const wrote = fillNames(s.name as never, (d.city.languages ?? []) as never, d.auto[s.id] ?? []);
          d.auto[s.id] = [...new Set([...(d.auto[s.id] ?? []), ...wrote])];
        }
      });
      toast('Names drafted — check them in each station');
      break;
    default: break;
  }
};

const ICON = { error: 'alert', warn: 'alert', tip: 'bulb' } as const;

export const CheckPanel: React.FC<{ issues: Issue[] }> = ({ issues }) => {
  const sc = Math.round(score(issues));
  const counts = useMemo(() => ({ error: issues.filter((i) => i.level === 'error').length, warn: issues.filter((i) => i.level === 'warn').length, tip: issues.filter((i) => i.level === 'tip').length }), [issues]);
  const show = (i: Issue) => {
    if (i.station) { select({ kind: 'station', id: i.station }); canvasApi.focus(i.station); }
    else if (i.line) select({ kind: 'line', id: i.line });
  };
  return (
    <div className="insp">
      <div className="score">
        <svg viewBox="0 0 64 64" width={64} height={64}>
          <circle cx={32} cy={32} r={27} className="ring-bg" />
          <circle cx={32} cy={32} r={27} className={`ring ${sc >= 85 ? 'good' : sc >= 60 ? 'ok' : 'bad'}`} strokeDasharray={`${(sc / 100) * 169.6} 169.6`} transform="rotate(-90 32 32)" />
          <text x={32} y={38} textAnchor="middle">{sc}</text>
        </svg>
        <div>
          <b>{issues.length ? 'Design check' : 'Looks good'}</b>
          <span>{counts.error} to fix · {counts.warn} to look at · {counts.tip} tips</span>
        </div>
      </div>
      {!issues.length && <p className="muted pad">No overlapping names, sharp turns, clashing colours or missing names. Nice diagram.</p>}
      <ul className="issues">
        {issues.map((i) => (
          <li key={i.key} className={i.level}>
            <button type="button" className="issue-main" onClick={() => show(i)}>
              <Ico name={ICON[i.level]} size={18} />
              <span><b>{i.title}</b><small>{i.detail}</small><em>{i.rule}</em></span>
            </button>
            {i.fix && <Btn small kind={i.level === 'error' ? 'filled' : 'tinted'} onClick={() => applyFix(i)}>{i.fix.label}</Btn>}
          </li>
        ))}
      </ul>
    </div>
  );
};
