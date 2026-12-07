import React, { useMemo, useState } from 'react';
import type { City, Lang, ServiceState } from '../core/types';
import { loc, t } from '../core/i18n';
import { Icon } from './Icon';

interface Props {
  city: City;
  service: ServiceState;
  lang: Lang;
  dark: boolean;
  title: string;
  onPick: (id: string) => void;
  onClose: () => void;
  /** When true, closed stations remain tappable (used by the service manager). */
  allowClosed?: boolean;
  /** Stations that can start/end a trip (open, not closed). Others are listed but disabled. */
  isUsable?: (id: string) => boolean;
}

/** Lower case, no accents, no punctuation, and no words that every station name has. */
const norm = (s: string) => s.normalize('NFKD').replace(/\p{M}+/gu, (m) => (/[\u0300-\u036f]/.test(m) ? '' : m)).toLowerCase()
  .replace(/\bmetro( station)?\b|\bstation\b/g, ' ').replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ').trim();

/** How well a name matches what was typed: 0 exactly, 1 from its start, 2 from a word's start, 3 by initials ("mcc"), 4 anywhere; null if not. */
const matchScore = (name: string, q: string, raw: string): number | null => {
  if (!name || !q) return null;
  if (name === q || name.replace(/ /g, '') === q.replace(/ /g, '')) return 0;
  if (name.startsWith(q)) return 1;
  if ((' ' + name).includes(' ' + q)) return 2;
  const initials = raw.split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean).map((w) => w[0].toLowerCase()).join('');
  if (q.length >= 2 && !q.includes(' ') && initials.startsWith(q)) return 3;
  if (name.replace(/ /g, '').includes(q.replace(/ /g, ''))) return 4;
  return null;
};

export const StationSearch: React.FC<Props> = ({
  city, service, lang, dark, title, onPick, onClose, allowClosed, isUsable,
}) => {
  const [q, setQ] = useState('');

  const results = useMemo(() => {
    const all = Object.values(city.stations);
    const query = q.trim();
    if (!query) {
      const rank = (s: (typeof all)[number]) => (isUsable && !isUsable(s.id) ? 2 : 0) + (s.lines.length > 1 ? 0 : 1);
      return [...all].sort((a, b) => rank(a) - rank(b) || loc(a.name, lang).localeCompare(loc(b.name, lang))).map((s) => ({ s, via: undefined as string | undefined }));
    }
    // Like people talk: names in every language, nicknames, old names and short forms ("CP", "HUDA City", "T3"),
    // best match first: exactly, then from the start, then a word's start, then initials, then anywhere.
    const qn = norm(query);
    const scored: { s: (typeof all)[number]; score: number; via?: string }[] = [];
    for (const st of all) {
      let best = Infinity, via: string | undefined;
      const names = Object.values(st.name).filter((x): x is string => !!x);
      const forms: [string, boolean][] = [...names.map((n): [string, boolean] => [n, false]), ...(st.alias ?? []).map((a): [string, boolean] => [a, true])];
      for (const [f, isAlias] of forms) {
        const sc = matchScore(norm(f), qn, f);
        if (sc === null) continue;
        const v = sc * 2 + (isAlias ? 1 : 0);
        if (v < best) { best = v; via = isAlias ? f : undefined; }
      }
      if (best < Infinity) scored.push({ s: st, score: best, via });
    }
    const usable = (s: (typeof all)[number]) => (isUsable && !isUsable(s.id) ? 1 : 0);
    return scored.sort((a, b) => usable(a.s) - usable(b.s) || a.score - b.score || (b.s.lines.length > 1 ? 1 : 0) - (a.s.lines.length > 1 ? 1 : 0)
      || loc(a.s.name, lang).localeCompare(loc(b.s.name, lang))).map(({ s, via }) => ({ s, via }));
  }, [city, q, lang, isUsable]);

  const color = (lineId: string) => {
    const l = city.lines.find((x) => x.id === lineId)!;
    return dark && l.colorDark ? l.colorDark : l.color;
  };

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="modal">
        <div className="mhead">
          {title}
          <button className="x" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
        </div>
        <div className="searchbox">
          <span style={{ color: 'var(--ink-faint)', display: 'inline-flex' }}><Icon name="search" /></span>
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('search_station', lang)}
          />
        </div>
        <div className="stlist">
          {results.map(({ s, via }) => {
            const closed = !!service.closures[s.id];
            const future = !closed && isUsable ? !isUsable(s.id) : false;
            return (
              <button
                key={s.id}
                className={`strow${closed ? ' closedrow' : ''}${future ? ' futurerow' : ''}`}
                disabled={(closed && !allowClosed) || future}
                onClick={() => onPick(s.id)}
              >
                <span className="lines">
                  {s.lines.map((l) => <i key={l} style={{ background: color(l) }} />)}
                </span>
                <span className="name">{loc(s.name, lang)}{via && <small className="via">{via}</small>}</span>
                <span className="sub">
                  {closed ? t('closed', lang) : future ? t('under_construction', lang) : s.lines.length > 1 ? t('interchange', lang) : ''}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
};
