import React, { useMemo, useState } from 'react';
import { useDoc } from './docctx';
import type { LabelDir, Lang, LineDef, Status } from '../core/types';
import { LANG_META, langMenu, loc } from '../core/i18n';
import { edit, getState, select, setUI, toast, useBuilder } from './store';
import * as A from './actions';
import { GRID } from './doc';
import { canvasApi } from './camera';
import { Btn, Group, InlineText, Row, Segmented, Switch } from './ui';
import { Ico } from './icons';
import { PALETTES } from './styles';
import { haversineM } from './engine/frame';
import { layoutCity, runKey } from './engine/layout';
import { contrast } from './engine/color';
import { StationCatchment } from './data/Catchment';

/** Everything about the selection: a station, a line, a run of the diagram — or the map itself. */
export const Inspector: React.FC = () => {
  const sel = useBuilder((s) => s.ui.selection);
  const doc = useDoc();
  if (sel.kind === 'station' && doc.city.stations[sel.id]) return <StationPanel id={sel.id} />;
  if (sel.kind === 'line' && doc.city.lines.some((l) => l.id === sel.id)) return <LinePanel id={sel.id} />;
  if (sel.kind === 'run') return <RunPanel line={sel.line} a={sel.a} b={sel.b} />;
  return <MapPanel />;
};

/** All thirteen languages, the map's own first; drafts marked "auto". */
const NamesGroup: React.FC<{ id: string; name: Record<string, string | undefined>; skip?: Lang }> = ({ id, name, skip }) => {
  const doc = useDoc();
  const auto = doc.auto?.[id] ?? [];
  const [all, setAll] = useState(false);
  const menu = langMenu(doc.city.languages);
  const langs = [...menu.top, ...menu.rest].map((m) => m.id).filter((l) => l !== skip);
  const shown = all ? langs : langs.filter((l) => l === 'en' || doc.city.languages?.includes(l) || l === doc.langs.secondary || l === doc.langs.primary);
  return (
    <Group title="Names" foot={auto.length ? 'Names marked auto were spelled out from English. Type over any of them.' : undefined}>
      {shown.map((l) => (
        <label key={l} className="row namerow">
          <span className="row-label">{LANG_META[l].native}{auto.includes(l) && <em className="auto">auto</em>}</span>
          <input value={name[l] ?? ''} dir={LANG_META[l].rtl ? 'rtl' : 'ltr'} lang={l} placeholder={l === 'en' ? 'Name' : '—'} spellCheck={false}
            onChange={(e) => edit('Rename', (d) => A.setName(d, id, l, e.target.value), `name|${id}|${l}`)} />
        </label>
      ))}
      <button type="button" className="row tap more" onClick={() => setAll((a) => !a)}>
        <span className="row-label">{all ? 'Fewer languages' : `All ${langs.length} languages`}</span>
        <Ico name="chevron-down" size={16} className={all ? 'flip' : ''} />
      </button>
    </Group>
  );
};

/** Split an interchange back into one station per line (one undo step). */
export const splitInterchange = (id: string) => {
  let made: string[] = [];
  edit('Split interchange', (d) => { made = A.splitStation(d, id); });
  if (made.length) toast(`Split into ${made.length + 1} stations`);
};

const STATUS: { value: Status; label: string }[] = [{ value: 'open', label: 'Open' }, { value: 'construction', label: 'Building' }, { value: 'planned', label: 'Planned' }];
const SIDES: (LabelDir | 'auto')[] = ['nw', 'n', 'ne', 'w', 'auto', 'e', 'sw', 's', 'se'];

const StationPanel: React.FC<{ id: string }> = ({ id }) => {
  const doc = useDoc();
  const view = useBuilder((s) => s.ui.view);
  const st = doc.city.stations[id];
  const lang = doc.langs.primary;
  const lines = doc.city.lines.filter((l) => l.stations.includes(id));
  const pinned = doc.city.layout?.nodes[id];
  const required = lines.some((l) => l.stations[0] === id || l.stations[l.stations.length - 1] === id) || lines.length > 1;
  const side = (view === 'schem' ? st.label : st.geoLabel) ?? 'auto';
  // nearest other station: a hint to join them when they are close
  const near = useMemo(() => {
    if (!st.geo) return null;
    let best: { id: string; m: number } | null = null;
    for (const o of Object.values(doc.city.stations)) {
      if (o.id === id || !o.geo || o.lines.some((l) => st.lines.includes(l))) continue;
      const m = haversineM(st.geo, o.geo);
      if (!best || m < best.m) best = { id: o.id, m };
    }
    return best && best.m < 300 ? best : null;
  }, [doc.city.stations, id, st]);
  return (
    <div className="insp">
      <div className="insp-head">
        <div className="insp-kicker">{lines.length > 1 ? 'Interchange' : 'Station'}</div>
        <InlineText id="insp-name" className="insp-title" value={loc(st.name, lang)} dir={LANG_META[lang].rtl ? 'rtl' : 'ltr'}
          onChange={(v) => edit('Rename station', (d) => A.setName(d, id, lang, v), `name|${id}|${lang}`)} />
        <div className="insp-lines">
          {lines.map((l) => (
            <button key={l.id} type="button" className="lchip" onClick={() => select({ kind: 'line', id: l.id })}>
              <i style={{ background: l.color }}>{l.short}</i>{loc(l.name, lang)}
            </button>
          ))}
          {!lines.length && <span className="muted">Not on a line yet — use Draw and tap it</span>}
        </div>
      </div>

      {near && (
        <div className="callout">
          <Ico name="merge" size={18} />
          <span>{loc(doc.city.stations[near.id].name, lang)} is {Math.round(near.m)} m away. Make them one interchange?</span>
          <Btn small onClick={() => { edit('Join stations', (d) => A.mergeStations(d, near.id, id)); select({ kind: 'station', id: near.id }); toast('Joined — now an interchange'); }}>Join</Btn>
        </div>
      )}

      {lines.length > 1 && <ChangesGroup id={id} />}

      <NamesGroup id={id} name={st.name as never} />

      <Group title={view === 'schem' ? 'On the diagram' : 'On the real map'} foot={view === 'schem' ? 'Key stations stay where you put them; the others are spaced evenly between them. Drag a name to choose its side.' : 'Drag the station to its real place. Drag a name to choose its side.'}>
        <Row label="Name side">
          <div className="compass">
            {SIDES.map((sd) => (
              <button key={sd} type="button" className={side === sd ? 'on' : ''} aria-label={sd} onClick={() => edit('Name side', (d) => {
                const s2 = d.city.stations[id];
                if (sd === 'auto') { if (view === 'schem') delete s2.label; else delete s2.geoLabel; }
                else if (view === 'schem') s2.label = sd; else s2.geoLabel = sd;
              })}>{sd === 'auto' ? <i className="c-auto" /> : <i className={`c-${sd}`} />}</button>
            ))}
          </div>
        </Row>
        {view === 'schem' && (
          <Row label="Key station" sub={required ? 'Line ends and interchanges always are' : pinned ? `Grid ${pinned[0]}, ${pinned[1]}` : 'Placed by the layout'}>
            <Switch on={!!pinned} onChange={(v) => {
              if (required) return;
              if (v) { const p = layoutCity(getState().doc!.city).pos[id]; if (p) edit('Pin station', (d) => A.moveSchem(d, id, p)); }
              else edit('Unpin station', (d) => A.unpin(d, id));
            }} />
          </Row>
        )}
        <Row label="Find on map" icon="search" onClick={() => canvasApi.focus(id)} chevron />
      </Group>

      <Group title="Facilities">
        <Row label="Parking" icon="parking">
          <Segmented small value={st.facilities?.parking ?? 'none'} onChange={(v) => edit('Parking', (d) => { const s2 = d.city.stations[id]; s2.facilities = { ...(s2.facilities ?? {}), parking: v === 'none' ? undefined : v as never }; })}
            options={[{ value: 'none', label: 'None' }, { value: 'two-wheeler', label: '2-wheeler' }, { value: 'car', label: 'Car' }]} />
        </Row>
        <Row label="Step-free (lifts)" icon="access">
          <Switch on={!!st.facilities?.stepFree} onChange={(v) => edit('Step-free', (d) => { const s2 = d.city.stations[id]; s2.facilities = { ...(s2.facilities ?? {}), stepFree: v }; })} />
        </Row>
        {(['train', 'bus', 'flight'] as const).map((k) => (
          <Row key={k} label={k === 'train' ? 'Railway station' : k === 'bus' ? 'Bus terminus' : 'Airport'} icon={k === 'train' ? 'train' : k === 'bus' ? 'bus' : 'plane'}>
            <Switch on={!!st.connects?.includes(k)} onChange={(v) => edit('Connections', (d) => {
              const s2 = d.city.stations[id];
              const c = new Set(s2.connects ?? []);
              if (v) c.add(k); else c.delete(k);
              s2.connects = [...c];
            })} />
          </Row>
        ))}
      </Group>

      <StationCatchment id={id} />

      {st.geo && <p className="coords">{st.geo[0].toFixed(5)}, {st.geo[1].toFixed(5)}</p>}
      <div className="insp-actions">
        <Btn kind="danger" icon="trash" full onClick={() => { edit('Delete station', (d) => A.deleteStation(d, id)); select({ kind: 'none' }); }}>Delete station</Btn>
      </div>
    </div>
  );
};

/** Walking time between each pair of lines at an interchange (the router uses them), and a way to split it. */
const ChangesGroup: React.FC<{ id: string }> = ({ id }) => {
  const doc = useDoc();
  const lang = doc.langs.primary;
  const byId = new Map(doc.city.lines.map((l) => [l.id, l]));
  const changes = doc.city.transfers.map((t, i) => ({ t, i })).filter(({ t }) => t.station === id && byId.has(t.from) && byId.has(t.to));
  const chip = (lid: string) => { const l = byId.get(lid)!; return <i className="tchip" style={{ background: l.color }} title={loc(l.name, lang)}>{l.short || '·'}</i>; };
  return (
    <Group title="Changing lines" foot={changes.length ? 'Minutes to walk between platforms. New interchanges start at 3.' : 'No changes yet: the router cannot plan a trip across these lines here.'}>
      {changes.map(({ t, i }) => (
        <Row key={`${t.from}>${t.to}`} label={<span className="tpair">{chip(t.from)}<Ico name="chevron-right" size={12} />{chip(t.to)}</span>}>
          <input className="field num" type="number" min={0} max={30} value={t.time} aria-label="Minutes to change"
            onChange={(e) => edit('Change time', (d) => { const tr = d.city.transfers[i]; if (tr) tr.time = Math.max(0, Number(e.target.value) || 0); }, `xfer|${id}|${t.from}|${t.to}`)} />
        </Row>
      ))}
      {!changes.length && <Row label="Add changes" icon="plus" onClick={() => edit('Add changes', (d) => A.linkTransfers(d, id))} />}
      <Row label="Split into separate stations" icon="flip" onClick={() => splitInterchange(id)} />
    </Group>
  );
};

const LinePanel: React.FC<{ id: string }> = ({ id }) => {
  const doc = useDoc();
  const tool = useBuilder((s) => s.ui.tool);
  const line = doc.city.lines.find((l) => l.id === id)!;
  const lang = doc.langs.primary;
  const [pal, setPal] = useState(PALETTES[0].id);
  const palette = PALETTES.find((p) => p.id === pal)!;
  const status = line.status ?? 'open';
  const c = contrast(line.color, doc.style.background);
  const km = useMemo(() => {
    let m = 0;
    for (let i = 0; i < line.stations.length - 1; i++) {
      const a = doc.city.stations[line.stations[i]]?.geo, b = doc.city.stations[line.stations[i + 1]]?.geo;
      if (a && b) m += haversineM(a, b);
    }
    return m / 1000;
  }, [line, doc.city.stations]);
  const set = (label: string, fn: (l: LineDef) => void, key?: string) => edit(label, (d) => { const l = d.city.lines.find((x) => x.id === id); if (l) fn(l as LineDef); }, key);
  return (
    <div className="insp">
      <div className="insp-head">
        <div className="insp-kicker">Line · {line.stations.length} stations · {km.toFixed(1)} km</div>
        <div className="insp-line-title">
          <input className="short" value={line.short ?? ''} maxLength={4} style={{ background: line.color }} aria-label="Line code"
            onChange={(e) => set('Line code', (l) => { l.short = e.target.value; }, `short|${id}`)} />
          <InlineText className="insp-title" value={loc(line.name, lang)} onChange={(v) => edit('Rename line', (d) => A.setName(d, id, lang, v), `name|${id}|${lang}`)} />
        </div>
      </div>

      <Group title="Colour" foot={c < 3 ? `Low contrast with the background (${c.toFixed(1)}:1). Lines need at least 3:1 to stay visible.` : undefined}>
        <div className="palette-tabs">
          <Segmented small value={pal} onChange={setPal} options={PALETTES.map((p) => ({ value: p.id, label: p.id === 'metro' ? 'Metro' : p.id === 'okabe' ? 'Okabe–Ito' : p.name.replace('Tol ', 'Tol ') }))} />
        </div>
        <div className="swatches">
          {palette.colors.map((col) => (
            <button key={col} type="button" className={`sw-c${col.toLowerCase() === line.color.toLowerCase() ? ' on' : ''}`} style={{ background: col }} aria-label={col}
              onClick={() => set('Line colour', (l) => { l.color = col; l.colorDark = col; })} />
          ))}
          <label className="sw-c custom" data-tip="Any colour">
            <input type="color" value={line.color} onChange={(e) => set('Line colour', (l) => { l.color = e.target.value; l.colorDark = e.target.value; }, `color|${id}`)} />
            <Ico name="plus" size={14} />
          </label>
        </div>
      </Group>

      <Group title="Status" foot={status !== 'open' ? 'Unfinished lines are drawn fainter (or dashed — see Style).' : undefined}>
        <Row label="Whole line"><Segmented small value={status} onChange={(v) => set('Line status', (l) => { l.status = v; if (v === 'open') { delete l.opens; } })} options={STATUS} /></Row>
        {status !== 'open' && (
          <Row label="Opens">
            <input className="field" value={line.opens ?? ''} placeholder="2028" onChange={(e) => set('Opening', (l) => { l.opens = e.target.value || undefined; }, `opens|${id}`)} />
          </Row>
        )}
        <Row label="Ring line" sub="Trains go round and round">
          <Switch on={!!line.loop} onChange={(v) => set('Ring line', (l) => {
            if (v && l.stations.length > 2 && l.stations[0] !== l.stations[l.stations.length - 1]) { l.stations.push(l.stations[0]); l.loop = true; }
            if (!v && l.loop) { if (l.stations[0] === l.stations[l.stations.length - 1]) l.stations.pop(); l.loop = false; }
          })} />
        </Row>
        <Row label="Trains every" sub="Peak / off-peak minutes">
          <span className="pair">
            <input className="field num" type="number" min={1} max={60} value={line.headway.peak} onChange={(e) => set('Frequency', (l) => { l.headway.peak = Number(e.target.value) || 1; }, `hw|${id}`)} />
            <input className="field num" type="number" min={1} max={90} value={line.headway.offPeak} onChange={(e) => set('Frequency', (l) => { l.headway.offPeak = Number(e.target.value) || 1; }, `hw2|${id}`)} />
          </span>
        </Row>
      </Group>

      <NamesGroup id={id} name={line.name as never} skip={lang} />

      <Group title="Stations" foot="Tap a station to edit it.">
        <ol className="stlist">
          {line.stations.map((sid, i) => {
            const s = doc.city.stations[sid];
            if (!s) return null;
            const hub = s.lines.length > 1;
            return (
              <li key={`${sid}${i}`}>
                <button type="button" onClick={() => { select({ kind: 'station', id: sid }); canvasApi.focus(sid); }}>
                  <i className={hub ? 'hub' : ''} style={{ borderColor: line.color }} />
                  <span>{loc(s.name, lang)}</span>
                  {hub && <small>{doc.city.lines.filter((l) => l.id !== id && l.stations.includes(sid)).map((l) => <b key={l.id} style={{ background: l.color }}>{l.short}</b>)}</small>}
                </button>
              </li>
            );
          })}
        </ol>
      </Group>

      <div className="insp-actions">
        <Btn icon="route" full kind={tool === 'line' ? 'filled' : 'tinted'} onClick={() => setUI({ tool: 'line', drawing: id })}>Continue drawing</Btn>
        <Btn icon="swap" full kind="gray" onClick={() => set('Reverse line', (l) => { l.stations.reverse(); })}>Reverse direction</Btn>
        <Btn icon="trash" full kind="danger" onClick={() => { edit('Delete line', (d) => A.deleteLine(d, id)); select({ kind: 'none' }); setUI({ drawing: null }); }}>Delete line</Btn>
      </div>
    </div>
  );
};

const RunPanel: React.FC<{ line: string; a: string; b: string }> = ({ line, a, b }) => {
  const doc = useDoc();
  const l = doc.city.lines.find((x) => x.id === line);
  const lang = doc.langs.primary;
  if (!l) return null;
  const runs = doc.city.layout?.runs ?? {};
  const fwd = runs[runKey(a, b)], rev = runs[runKey(b, a)];
  const shape = Array.isArray(fwd) || Array.isArray(rev) ? 'via' : fwd ?? (rev ? (rev === 'diag' ? 'ortho' : 'diag') : 'diag');
  const ia = l.stations.indexOf(a), ib = l.stations.indexOf(b);
  const n = Math.abs(ib - ia);
  const angles = doc.style.angles;
  return (
    <div className="insp">
      <div className="insp-head">
        <div className="insp-kicker">Stretch of {loc(l.name, lang)} · {n} {n === 1 ? 'gap' : 'gaps'}</div>
        <div className="insp-title static">{loc(doc.city.stations[a]?.name, lang)} – {loc(doc.city.stations[b]?.name, lang)}</div>
      </div>
      <Group title="Bend" foot={angles === 'curve' || angles === 'free' ? 'This map uses curves or free angles, so stretches have no fixed bend.' : 'Which way the stretch turns between its two key stations. The stations between are spaced evenly along it.'}>
        <Row label="Shape">
          <Segmented small value={shape as string} onChange={(v) => edit('Stretch shape', (d) => {
            const r = d.city.layout!.runs ??= {};
            delete r[runKey(b, a)];
            if (v === 'via') return;
            r[runKey(a, b)] = v as 'diag' | 'ortho';
          })} options={[{ value: 'diag', label: 'Diagonal first' }, { value: 'ortho', label: 'Straight first' }]} />
        </Row>
      </Group>
      <div className="insp-actions">
        <Btn icon="pointer" full kind="gray" onClick={() => select({ kind: 'line', id: line })}>Select the whole line</Btn>
      </div>
    </div>
  );
};

const MapPanel: React.FC = () => {
  const doc = useDoc();
  const menu = langMenu(doc.city.languages);
  const opts = [...menu.top, ...menu.rest];
  const nSt = Object.keys(doc.city.stations).length;
  const hubs = Object.values(doc.city.stations).filter((s) => s.lines.length > 1).length;
  return (
    <div className="insp">
      <div className="insp-head">
        <div className="insp-kicker">{doc.base ? 'Based on the real network' : 'New network'}</div>
        <InlineText className="insp-title" value={doc.title} onChange={(v) => edit('Rename map', (d) => { d.title = v; }, 'title')} />
        <p className="muted">{doc.city.lines.length} lines · {nSt} stations · {hubs} interchanges</p>
      </div>
      <Group title="Languages" foot="Names are printed in the first language; the second goes underneath (switch it off in Style).">
        <Row label="Names in">
          <select className="field" value={doc.langs.primary} onChange={(e) => edit('Language', (d) => { d.langs.primary = e.target.value as Lang; })}>
            {opts.map((m) => <option key={m.id} value={m.id}>{m.native}</option>)}
          </select>
        </Row>
        <Row label="Second language">
          <select className="field" value={doc.langs.secondary ?? ''} onChange={(e) => edit('Language', (d) => { d.langs.secondary = (e.target.value || null) as Lang | null; })}>
            <option value="">None</option>
            {opts.filter((m) => m.id !== doc.langs.primary).map((m) => <option key={m.id} value={m.id}>{m.native}</option>)}
          </select>
        </Row>
      </Group>
      <Group title="City">
        <Row label="City name"><input className="field" value={doc.city.name.en} onChange={(e) => edit('City name', (d) => { d.city.name.en = e.target.value; }, 'cityname')} /></Row>
        <Row label="Operator"><input className="field" value={doc.city.agency} onChange={(e) => edit('Operator', (d) => { d.city.agency = e.target.value; }, 'agency')} /></Row>
      </Group>
      <Group title="Diagram" foot={doc.schematic === 'live' ? 'The diagram follows the real map: move a station on the real map and the diagram redraws itself. Drag anything on the diagram to take over by hand.' : 'The diagram is yours: it only changes when you move things, or press Generate.'}>
        <Row label="Diagram" sub={doc.schematic === 'live' ? 'Automatic' : 'Drawn by hand'}>
          <Switch on={doc.schematic === 'live'} onChange={(v) => edit('Automatic diagram', (d) => { d.schematic = v ? 'live' : 'edited'; })} label="Automatic diagram" />
        </Row>
        <Row label="Grid" sub={`${GRID / 2}-unit steps; stations snap to it`}>
          <Switch on={useBuilder((s) => s.ui.grid)} onChange={(v) => setUI({ grid: v })} />
        </Row>
      </Group>
      <p className="muted small pad">Tip: select a station or line to edit it. Right-click (or press and hold) anything for more.</p>
    </div>
  );
};
