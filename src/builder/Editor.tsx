import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { loc } from '../core/i18n';
import { Canvas, type CanvasMenu } from './Canvas';
import { canvasApi } from './camera';
import { closeDoc, edit, getState, inGesture, redo, rememberBasemap, replaceDerived, select, setUI, toast, undo, useBuilder, type Tool } from './store';
import * as A from './actions';
import { GRID, type BuilderDoc } from './doc';
import { generate } from './generate';
import { Btn, IconBtn, InlineText, Menu, Segmented, Sheet, Tips, type MenuItem } from './ui';
import { Ico } from './icons';
import { Inspector, splitInterchange } from './Inspector';
import { StylePanel } from './StylePanel';
import { LayersPanel } from './LayersPanel';
import { CheckPanel, useLint } from './CheckPanel';
import { StatsPanel } from './StatsPanel';
import { GeneratePanel, loadGenOpts, type GenOpts } from './GeneratePanel';
import { ExportPanel } from './ExportPanel';
import { CoachTip, SHORTCUTS, Tour, coach, resetTips, tourDone } from './Tour';
import { dataCity } from './data/chennai';
import { DeferredDoc } from './docctx';
import { layoutCity } from './engine/layout';

/**
 * The editor: canvas in the middle, tools on the left, everything about the
 * selection (and the map's style, layers, checks and numbers) in a panel on
 * the right — or a bottom sheet on a phone.
 */

const useMedia = (q: string) => {
  const [m, setM] = useState(() => matchMedia(q).matches);
  useEffect(() => {
    const mq = matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [q]);
  return m;
};

const TOOLS: { id: Tool; icon: 'pointer' | 'route' | 'circle-plus' | 'hand'; label: string; tip: string; kbd: string }[] = [
  { id: 'select', icon: 'pointer', label: 'Select', tip: 'Select and move — drag stations, names and the map', kbd: 'V' },
  { id: 'line', icon: 'route', label: 'Draw', tip: 'Draw a line — tap to add stations, tap a station to share it', kbd: 'L' },
  { id: 'station', icon: 'circle-plus', label: 'Station', tip: 'Add a station — tap a line to insert one', kbd: 'S' },
  { id: 'pan', icon: 'hand', label: 'Pan', tip: 'Move around (or hold Space)', kbd: 'H' },
];

type Panel = NonNullable<ReturnType<typeof getState>['ui']['panel']>;
const PANELS: { id: Panel; label: string; icon: 'pen' | 'palette' | 'layers' | 'checks' | 'chart' | 'share' }[] = [
  { id: 'inspect', label: 'Edit', icon: 'pen' },
  { id: 'style', label: 'Style', icon: 'palette' },
  { id: 'layers', label: 'Layers', icon: 'layers' },
  { id: 'lint', label: 'Check', icon: 'checks' },
  { id: 'stats', label: 'Numbers', icon: 'chart' },
];

/** Stations' real positions and every line's stops: what the live diagram depends on. */
const geoKeyOf = (d: BuilderDoc) => JSON.stringify([Object.values(d.city.stations).map((s) => s.geo), d.city.lines.map((l) => l.stations), d.style.angles]);

export const Editor: React.FC = () => {
  const lines = useBuilder((s) => s.doc!.city.lines);
  const title = useBuilder((s) => s.doc!.title);
  const lang = useBuilder((s) => s.doc!.langs.primary);
  const ui = useBuilder((s) => s.ui);
  const canUndo = useBuilder((s) => s.past.length > 0);
  const canRedo = useBuilder((s) => s.future.length > 0);
  const narrow = useMedia('(max-width: 760px)');
  const [menu, setMenu] = useState<CanvasMenu | null>(null);
  const [genOpen, setGenOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [tour, setTour] = useState(() => !tourDone());
  const [gen, setGen] = useState<GenOpts>(loadGenOpts);
  const issues = useLint();
  const panel: Panel = ui.panel ?? 'inspect';

  // ---- generate ----
  const runGenerate = useCallback(async (o: GenOpts, quiet = false) => {
    const d = getState().doc!;
    if (!d.city.lines.some((l) => l.stations.length > 1)) { toast('Draw a line with two or more stations first'); return; }
    setUI({ generating: 0 });
    const keep = o.keepHeld
      ? Object.fromEntries((d.held ?? []).filter((id) => d.city.layout?.nodes[id]).map((id) => [id, d.city.layout!.nodes[id]]))
      : undefined;
    const city = { ...d.city, layout: { ...(d.city.layout ?? { grid: GRID, nodes: {}, runs: {} }), angles: o.angles } };
    const res = await generate(city, d.frame, { angles: o.angles, spacing: o.spacing, fisheye: o.fisheye, fidelity: o.fidelity, keep, grid: GRID }, (n) => setUI({ generating: n }));
    setUI({ generating: null });
    if (!res) return;
    edit('Generate diagram', (dd) => {
      A.setAngles(dd, o.angles);
      dd.city.layout!.nodes = { ...res.nodes };
      dd.city.layout!.runs = { ...res.runs };
      dd.schematic = 'live';
      if (!o.keepHeld) dd.held = [];
    });
    if (getState().ui.view !== 'schem') setUI({ view: 'schem' });
    else setTimeout(() => canvasApi.fit(), 480);
    if (!quiet) toast('Diagram generated — drag anything to adjust it');
  }, []);

  // ---- selection opens the inspector ----
  useEffect(() => {
    if (ui.selection.kind !== 'none' && !narrow) { setPanelOpen(true); if (ui.panel !== 'inspect' && ui.panel !== null) setUI({ panel: 'inspect' }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.selection]);
  useEffect(() => { if (ui.panel && narrow) setSheetOpen(true); }, [ui.panel, narrow]);

  // first-use tips
  useEffect(() => { if (ui.tool !== 'pan') coach(ui.tool); }, [ui.tool]);
  useEffect(() => { if (ui.panel === 'style' || ui.panel === 'layers' || ui.panel === 'lint') coach(ui.panel); }, [ui.panel]);
  useEffect(() => { if (genOpen) coach('generate'); }, [genOpen]);
  useEffect(() => { if (exportOpen) coach('export'); }, [exportOpen]);
  useEffect(() => { if (ui.selection.kind === 'station' && dataCity(getState().doc!)) coach('catchment'); }, [ui.selection]);
  // generate from elsewhere (the design check's fix buttons)
  useEffect(() => {
    const on = () => runGenerate(loadGenOpts());
    window.addEventListener('builder:generate', on);
    return () => window.removeEventListener('builder:generate', on);
  }, [runGenerate]);
  const [help, setHelp] = useState<{ x: number; y: number } | null>(null);
  const [keys, setKeys] = useState(false);

  // ---- commands ----
  const setTool = (tool: Tool) => {
    const s = getState();
    let drawing = s.ui.drawing;
    if (tool === 'line' && !drawing && s.ui.selection.kind === 'line') drawing = s.ui.selection.id;
    if (tool !== 'line') drawing = null;
    setUI({ tool, drawing });
  };
  const deleteSelection = () => {
    const s = getState().ui.selection;
    if (s.kind === 'station') { edit('Delete station', (d) => A.deleteStation(d, s.id)); select({ kind: 'none' }); }
    else if (s.kind === 'line') { const d0 = getState().doc!; const nm = loc(d0.city.lines.find((l) => l.id === s.id)?.name, d0.langs.primary); edit('Delete line', (d) => A.deleteLine(d, s.id)); select({ kind: 'none' }); setUI({ drawing: null }); toast(`Deleted ${nm}`); }
  };
  const newLine = () => {
    let id = '';
    edit('New line', (d) => { id = A.addLine(d); });
    setUI({ tool: 'line', drawing: id, selection: { kind: 'line', id } });
    toast('Tap the map to place the first station');
  };
  const toggleView = () => setUI({ view: getState().ui.view === 'geo' ? 'schem' : 'geo' });
  const setBasemap = (b: 'streets' | 'satellite') => { rememberBasemap(b); setUI({ basemap: b }); };
  const toggleBasemap = () => setBasemap(getState().ui.basemap === 'satellite' ? 'streets' : 'satellite');

  // ---- keyboard ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tgt = e.target as HTMLElement;
      if (tgt.closest('input, textarea, select, [contenteditable]')) return;
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();
      if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (mod && k === 'y') { e.preventDefault(); redo(); return; }
      if (mod && (k === '0' || k === '1')) { e.preventDefault(); canvasApi.fit(); return; }
      if (mod && (k === '=' || k === '+')) { e.preventDefault(); canvasApi.zoomBy(1.6); return; }
      if (mod && k === '-') { e.preventDefault(); canvasApi.zoomBy(1 / 1.6); return; }
      if (mod && k === 's') { e.preventDefault(); toast('Saved in this browser — Share to export'); return; }
      if (mod || e.altKey) return;
      const s = getState();
      switch (k) {
        case 'v': case '1': setTool('select'); break;
        case 'l': case '2': setTool('line'); break;
        case 's': case '3': setTool('station'); break;
        case 'h': case '4': setTool('pan'); break;
        case 'm': case 'tab': e.preventDefault(); toggleView(); break;
        case 'b': toggleBasemap(); break;
        case 'g': if (e.shiftKey) runGenerate(gen); else setGenOpen((o) => !o); break;
        case 'n': newLine(); break;
        case 'f': case '0': canvasApi.fit(); break;
        case '=': case '+': canvasApi.zoomBy(1.6); break;
        case '-': case '_': canvasApi.zoomBy(1 / 1.6); break;
        case 'delete': case 'backspace': e.preventDefault(); deleteSelection(); break;
        case 'enter': if (s.ui.tool === 'line') { setUI({ drawing: null, tool: 'select' }); toast('Line finished'); } else if (s.ui.selection.kind !== 'none') { setUI({ panel: 'inspect' }); setTimeout(() => document.getElementById('insp-name')?.focus(), 30); } break;
        case 'escape':
          if (menu) setMenu(null);
          else if (genOpen) setGenOpen(false);
          else if (s.ui.tool === 'line' && s.ui.drawing) setUI({ drawing: null });
          else if (s.ui.selection.kind !== 'none') select({ kind: 'none' });
          else if (s.ui.tool !== 'select') setTool('select');
          break;
        case 'arrowup': case 'arrowdown': case 'arrowleft': case 'arrowright': {
          if (s.ui.selection.kind !== 'station') return;
          e.preventDefault();
          const id = s.ui.selection.id;
          const st = (e.shiftKey ? 4 : 1);
          const dx = k === 'arrowleft' ? -1 : k === 'arrowright' ? 1 : 0, dy = k === 'arrowup' ? -1 : k === 'arrowdown' ? 1 : 0;
          if (s.ui.view === 'schem') {
            const node = s.doc!.city.layout?.nodes[id];
            const cur = node ? { x: node[0] * GRID, y: node[1] * GRID } : null;
            if (!cur) { toast('Pin the station first (drag it once)'); return; }
            edit('Nudge station', (d) => A.moveSchem(d, id, { x: cur.x + dx * st * GRID / 2, y: cur.y + dy * st * GRID / 2 }), `nudge|${id}`);
          } else {
            const g = s.doc!.city.stations[id].geo;
            if (!g) return;
            const step = 0.00005 * st;
            edit('Nudge station', (d) => { d.city.stations[id].geo = [g[0] - dy * step, g[1] + dx * step]; }, `nudge|${id}`);
          }
          break;
        }
        case 'p': {
          if (s.ui.selection.kind !== 'station' || s.ui.view !== 'schem') return;
          const id = s.ui.selection.id;
          const d0 = s.doc!;
          const lines = d0.city.lines.filter((l) => l.stations.includes(id));
          const required = lines.some((l) => l.stations[0] === id || l.stations[l.stations.length - 1] === id) || lines.length > 1;
          if (d0.city.layout?.nodes[id] && (d0.held ?? []).includes(id)) {
            if (required) { edit('Unpin station', (d) => { d.held = (d.held ?? []).filter((h) => h !== id); }); toast('Generate may move it again (line ends stay key stations)'); }
            else { edit('Unpin station', (d) => A.unpin(d, id)); toast('Unpinned — the layout places it'); }
          } else {
            const p = layoutCity(d0.city).pos[id];
            if (p) { edit('Pin station', (d) => A.moveSchem(d, id, p)); toast('Pinned — Generate leaves it here'); }
          }
          break;
        }
        case '?': setTour(true); break;
        default: return;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menu, genOpen, gen, runGenerate]);

  // ---- context menu ----
  const menuItems = (m: CanvasMenu): (MenuItem | null)[] => {
    const d = getState().doc!;
    const view = getState().ui.view;
    if (m.hit.kind === 'station' || m.hit.kind === 'label') {
      const id = m.hit.id;
      const st = d.city.stations[id];
      const lines = d.city.lines.filter((l) => l.stations.includes(id));
      const endOf = lines.find((l) => l.stations[0] === id || l.stations[l.stations.length - 1] === id);
      const pinned = !!d.city.layout?.nodes[id];
      const required = lines.some((l) => l.stations[0] === id || l.stations[l.stations.length - 1] === id) || lines.length > 1;
      const hint = view === 'schem' ? st.label : st.geoLabel;
      return [
        { label: 'Rename', icon: 'pen', onClick: () => { select({ kind: 'station', id }); setUI({ panel: 'inspect' }); setPanelOpen(true); setSheetOpen(true); setTimeout(() => document.getElementById('insp-name')?.focus(), 60); } },
        endOf ? { label: `Continue ${loc(endOf.name, d.langs.primary)}`, icon: 'route', onClick: () => setUI({ tool: 'line', drawing: endOf.id, selection: { kind: 'line', id: endOf.id } }) } : null,
        { label: 'Start a new line here', icon: 'plus', onClick: () => { let lid = ''; edit('New line', (dd) => { lid = A.addLine(dd); dd.city.lines.find((l) => l.id === lid)!.stations.push(id); }); setUI({ tool: 'line', drawing: lid, selection: { kind: 'line', id: lid } }); } },
        view === 'schem' && pinned && !required ? { label: 'Let the layout place it', icon: 'refresh', onClick: () => edit('Unpin station', (dd) => A.unpin(dd, id)) } : null,
        hint ? { label: 'Name: place automatically', icon: 'type', onClick: () => edit('Name side', (dd) => { const s2 = dd.city.stations[id]; if (view === 'schem') delete s2.label; else delete s2.geoLabel; }) } : null,
        lines.length > 1 ? { label: 'Split into separate stations', icon: 'flip', onClick: () => splitInterchange(id) } : null,
        { label: 'Zoom to station', icon: 'search', onClick: () => canvasApi.focus(id) },
        null,
        { label: 'Delete station', icon: 'trash', danger: true, kbd: '⌫', onClick: () => { edit('Delete station', (dd) => A.deleteStation(dd, id)); select({ kind: 'none' }); } },
      ];
    }
    if (m.hit.kind === 'line') {
      const hit = m.hit;
      const l = d.city.lines.find((x) => x.id === hit.line)!;
      return [
        { label: 'Insert a station here', icon: 'circle-plus', onClick: () => { setUI({ tool: 'station' }); toast('Tap the line where the station goes'); } },
        { label: `Select ${loc(l.name, d.langs.primary)}`, icon: 'pointer', onClick: () => select({ kind: 'line', id: l.id }) },
        { label: 'Continue drawing this line', icon: 'route', onClick: () => setUI({ tool: 'line', drawing: l.id, selection: { kind: 'line', id: l.id } }) },
        null,
        { label: 'Delete line', icon: 'trash', danger: true, onClick: () => { edit('Delete line', (dd) => A.deleteLine(dd, l.id)); select({ kind: 'none' }); } },
      ];
    }
    return [
      { label: 'Start a new line here', icon: 'route', onClick: () => { newLine(); } },
      { label: view === 'geo' ? 'Show the diagram' : 'Show the real map', icon: view === 'geo' ? 'diagram' : 'globe', kbd: 'M', onClick: toggleView },
      { label: 'Generate diagram', icon: 'wand', kbd: 'G', onClick: () => setGenOpen(true) },
      { label: 'Fit map', icon: 'scan', kbd: 'F', onClick: () => canvasApi.fit() },
    ];
  };

  const drawingLine = ui.tool === 'line' ? lines.find((l) => l.id === ui.drawing) : undefined;
  const errors = issues.filter((i) => i.level === 'error').length;

  const panelBody = useMemo(() => (
    <DeferredDoc>
      {panel === 'inspect' && <Inspector />}
      {panel === 'style' && <StylePanel />}
      {panel === 'layers' && <LayersPanel />}
      {panel === 'lint' && <CheckPanel issues={issues} />}
      {panel === 'stats' && <StatsPanel />}
    </DeferredDoc>
  ), [panel, issues]);
  const tabs = (
    <Segmented id="tour-tabs" small value={panel} onChange={(v) => setUI({ panel: v })}
      options={PANELS.map((p) => ({ value: p.id, label: p.label, tip: p.id === 'lint' && issues.length ? `${issues.length} things to look at` : undefined }))} />
  );

  return (
    <div className={`ed${narrow ? ' narrow' : ''}${panelOpen && !narrow ? ' with-panel' : ''}`}>
      <Canvas onMenu={setMenu} />
      <LiveDiagram />

      {/* top bar */}
      <header className="bar top" data-inset="top">
        <button type="button" className="back" onClick={closeDoc} data-tip="All maps"><Ico name="chevron-left" size={22} /><span>Maps</span></button>
        <InlineText className="title" value={title} onChange={(v) => edit('Rename map', (d) => { d.title = v; }, 'title')} />
        <div className="spacer" />
        {!narrow && (
          <Segmented id="tour-view" value={ui.view} onChange={(v) => setUI({ view: v })}
            options={[{ value: 'geo', icon: 'globe', label: 'Real map', tip: 'Real map — draw on streets (M)' }, { value: 'schem', icon: 'diagram', label: 'Diagram', tip: 'Diagram — the schematic (M)' }]} />
        )}
        {!narrow && ui.view === 'geo' && (
          <Segmented id="basemap" small value={ui.basemap} onChange={setBasemap}
            options={[{ value: 'streets', icon: 'map', tip: 'Street map (B)' }, { value: 'satellite', icon: 'image', tip: 'Satellite — trace over the ground (B)' }]} />
        )}
        <div className="spacer" />
        <IconBtn icon="undo" tip="Undo" kbd="⌘Z" onClick={undo} disabled={!canUndo} />
        <IconBtn icon="redo" tip="Redo" kbd="⇧⌘Z" onClick={redo} disabled={!canRedo} />
        {!narrow && <span className="sep" />}
        <IconBtn id="tour-gen" icon="wand" label={narrow ? undefined : 'Generate'} tip="Generate a diagram from the real map" kbd="G" onClick={() => setGenOpen((o) => !o)} active={genOpen} className={ui.generating !== null ? 'busy' : ''} />
        <IconBtn id="tour-share" icon="share" tip="Export or share" onClick={() => setExportOpen(true)} />
        {!narrow && <IconBtn icon="help" tip="Help" kbd="?" onClick={() => { const r = document.querySelector('[aria-label="Help"]')?.getBoundingClientRect(); setHelp({ x: (r?.left ?? 900) - 160, y: (r?.bottom ?? 60) + 8 }); }} />}
        {!narrow && <IconBtn icon="panel" tip={panelOpen ? 'Hide panel' : 'Show panel'} onClick={() => setPanelOpen((o) => !o)} active={panelOpen} />}
      </header>

      {narrow && (
        <div className="viewswitch" data-inset="top">
          <Segmented id="tour-view" small value={ui.view} onChange={(v) => setUI({ view: v })}
            options={[{ value: 'geo', icon: 'globe', label: 'Real map' }, { value: 'schem', icon: 'diagram', label: 'Diagram' }]} />
          {ui.view === 'geo' && (
            <Segmented small value={ui.basemap} onChange={setBasemap}
              options={[{ value: 'streets', icon: 'map' }, { value: 'satellite', icon: 'image' }]} />
          )}
        </div>
      )}

      {/* tools */}
      {!narrow && (
        <nav className="rail" id="tour-tools" data-inset="left">
          {TOOLS.map((t) => <IconBtn key={t.id} icon={t.icon} tip={t.tip} kbd={t.kbd} active={ui.tool === t.id} onClick={() => setTool(t.id)} size={21} />)}
          <span className="rail-sep" />
          <IconBtn icon="plus" tip="Zoom in" kbd="+" onClick={() => canvasApi.zoomBy(1.6)} />
          <IconBtn icon="minus" tip="Zoom out" kbd="−" onClick={() => canvasApi.zoomBy(1 / 1.6)} />
          <IconBtn icon="scan" tip="Fit the whole map" kbd="F" onClick={() => canvasApi.fit()} />
          <IconBtn icon="grid" tip="Grid on the diagram" active={ui.grid} onClick={() => setUI({ grid: !ui.grid })} />
        </nav>
      )}

      {/* drawing hint */}
      {ui.tool !== 'select' && ui.tool !== 'pan' && (
        <div className="hintbar" data-inset="top">
          {ui.tool === 'line' ? (
            drawingLine ? (
              <>
                <i className="dot" style={{ background: drawingLine.color }} />
                <span><b>{loc(drawingLine.name, lang)}</b> — tap the map to add a station, tap a station to share it</span>
                <Btn small kind="filled" onClick={() => { setUI({ drawing: null, tool: 'select' }); toast('Line finished'); }}>Done</Btn>
              </>
            ) : <span>Tap the map to start a new line</span>
          ) : <span>Tap a line to insert a station, or the map for a new one</span>}
        </div>
      )}

      {/* lines */}
      <div className="linesbar" id="tour-lines" data-inset="bottom">
        <div className="lines-scroll">
          {lines.map((l) => {
            const on = (ui.selection.kind === 'line' && ui.selection.id === l.id) || ui.drawing === l.id;
            return (
              <button key={l.id} type="button" className={`chip${on ? ' on' : ''}`} onClick={() => {
                if (ui.tool === 'line') setUI({ drawing: l.id, selection: { kind: 'line', id: l.id } });
                else select({ kind: 'line', id: l.id });
              }} data-tip={`${loc(l.name, lang)} · ${l.stations.length} stations`}>
                <i className="badge-l" style={{ background: l.color }}>{l.short}</i>
                <span>{loc(l.name, lang)}</span>
              </button>
            );
          })}
          <button type="button" className="chip add" onClick={newLine} data-tip="New line" data-kbd="N"><Ico name="plus" size={16} /><span>New line</span></button>
        </div>
      </div>

      {/* phone toolbar */}
      {narrow && (
        <nav className="tabbar" id="tour-tools" data-inset="bottom">
          {TOOLS.slice(0, 3).map((t) => (
            <button key={t.id} type="button" className={ui.tool === t.id ? 'on' : ''} onClick={() => setTool(t.id)}><Ico name={t.icon} size={22} /><span>{t.label}</span></button>
          ))}
          <button type="button" onClick={() => { setUI({ panel: ui.panel ?? 'inspect' }); setSheetOpen(true); }}><Ico name="sliders" size={22} /><span>Edit</span>{errors > 0 && <i className="dotbadge" />}</button>
        </nav>
      )}

      {/* side panel / sheet */}
      {!narrow && panelOpen && (
        <aside className="panel" data-inset="right">
          <div className="panel-tabs">{tabs}</div>
          <div className="panel-body">{panelBody}</div>
        </aside>
      )}
      {narrow && (
        <Sheet open={sheetOpen} onClose={() => { setSheetOpen(false); setUI({ panel: null }); }} header={<div className="sheet-tabs">{tabs}</div>}>
          {panelBody}
        </Sheet>
      )}

      {genOpen && <GeneratePanel opts={gen} setOpts={setGen} onRun={(o) => runGenerate(o)} onClose={() => setGenOpen(false)} narrow={narrow} />}
      {exportOpen && <ExportPanel onClose={() => setExportOpen(false)} />}
      {menu && <Menu x={menu.x} y={menu.y} items={menuItems(menu)} onClose={() => setMenu(null)} />}
      {help && <Menu x={help.x} y={help.y} onClose={() => setHelp(null)} items={[
        { label: 'Show me around', icon: 'compass', onClick: () => setTour(true) },
        { label: 'Keyboard shortcuts', icon: 'keyboard', onClick: () => setKeys(true) },
        { label: 'Show tips again', icon: 'bulb', onClick: () => { resetTips(); toast('Tips will show again as you use each tool'); } },
      ]} />}
      {keys && (
        <div className="modal" role="dialog" aria-label="Keyboard shortcuts" onPointerDown={(e) => { if (e.target === e.currentTarget) setKeys(false); }}>
          <div className="modal-card">
            <div className="pop-head"><Ico name="keyboard" size={20} /><b>Keyboard shortcuts</b><button type="button" className="ib" onClick={() => setKeys(false)} aria-label="Close"><Ico name="x" size={18} /></button></div>
            <dl className="keys">{SHORTCUTS.map(([k, v]) => <React.Fragment key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></React.Fragment>)}</dl>
          </div>
        </div>
      )}
      <CoachTip />
      {ui.generating !== null && <div className="genbusy"><i className="spinner" /><span>Drawing the diagram…</span></div>}
      <Toast />
      {tour && <Tour narrow={narrow} onClose={() => setTour(false)} />}
      <Tips />
    </div>
  );
};

/** Keeps an automatic diagram in step with the real map (runs the generator after each change). */
const LiveDiagram: React.FC = () => {
  const stations = useBuilder((s) => s.doc!.city.stations);
  const lines = useBuilder((s) => s.doc!.city.lines);
  const angles = useBuilder((s) => s.doc!.style.angles);
  const schematic = useBuilder((s) => s.doc!.schematic);
  const geoKey = useMemo(() => JSON.stringify([Object.values(stations).map((s) => s.geo), lines.map((l) => l.stations), angles]), [stations, lines, angles]);
  useEffect(() => {
    if (schematic !== 'live') return;
    if (!lines.some((l) => l.stations.length > 1)) return;
    const timer = window.setTimeout(async () => {
      if (inGesture()) return;
      const d = getState().doc!;
      const key = geoKeyOf(d);
      const o = loadGenOpts();
      const city = { ...d.city, layout: { ...(d.city.layout ?? { grid: GRID, nodes: {}, runs: {} }), angles: d.style.angles } };
      const res = await generate(city, d.frame, { angles: d.style.angles, spacing: o.spacing, fisheye: o.fisheye, fidelity: o.fidelity, grid: GRID });
      const d2 = getState().doc!;
      if (!res || d2.schematic !== 'live' || geoKeyOf(d2) !== key || inGesture()) return;
      replaceDerived((dd) => { dd.city.layout!.nodes = { ...res.nodes }; dd.city.layout!.runs = { ...res.runs }; });
    }, 380);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geoKey, schematic]);
  return null;
};

const Toast: React.FC = () => {
  const msg = useBuilder((s) => s.ui.toast);
  const canUndo = useBuilder((s) => s.past.length > 0);
  const label = useBuilder((s) => s.label);
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => { if (msg) setShown(msg); }, [msg]);
  return (
    <div className={`toast${msg ? ' on' : ''}`} role="status" aria-live="polite">
      <span>{shown}</span>
      {canUndo && /Deleted|Joined|Split|generated/.test(shown ?? '') && <button type="button" onClick={() => { undo(); setUI({ toast: null }); }}>Undo {label ? label.toLowerCase() : ''}</button>}
    </div>
  );
};
