import React, { useEffect } from 'react';
import { edit, useBuilder } from './store';
import * as A from './actions';
import { Group, Row, Segmented, Slider, Switch } from './ui';
import { PRESETS, ensurePresetFont, type Preset, type StyleSpec } from './styles';
import { Interchange, Stop, Badge, type Mark } from './render';
import { pathD } from '../core/geometry';
import type { P } from '../core/layout';
import type { AngleSystem } from './engine/layout';

/** The house style: start from a famous map, then change any detail. */

const gf = (family: string) => `https://fonts.googleapis.com/css2?family=${family.replace(/ /g, '+')}:wght@400;500;600;700;800&display=swap`;
export const FONTS = ['Schibsted Grotesk', 'Inter', 'Cabin', 'Fira Sans', 'PT Sans', 'Source Sans 3', 'Hind', 'Hanken Grotesk', 'Instrument Sans', 'Noto Sans', 'Golos Text', 'Archivo', 'Lexend', 'IBM Plex Sans',
  'Atkinson Hyperlegible', 'Overpass', 'Public Sans', 'DM Sans', 'Work Sans', 'Manrope', 'Fira Sans', 'Barlow', 'Figtree', 'Onest'];
const fontCss = (f: string) => `'${f}', system-ui, sans-serif`;
const fontOf = (css: string) => css.match(/^'([^']+)'/)?.[1] ?? 'Schibsted Grotesk';

const ANGLES: { value: AngleSystem; label: string; tip: string }[] = [
  { value: 'oct', label: '45°', tip: 'Octilinear — Beck, Vignelli' },
  { value: 'rect', label: '90°', tip: 'Rectilinear — Berlin, many bus maps' },
  { value: 'hex', label: '60°', tip: 'Hexalinear — a calm triangular grid' },
  { value: 'curve', label: 'Curves', tip: 'Smooth curves — Moscow 2030 (Lebedev)' },
  { value: 'free', label: 'Free', tip: 'Straight lines at any angle' },
];

/** A tiny network drawn in a preset, for the gallery. */
const Sample: React.FC<{ style: StyleSpec }> = ({ style }) => {
  const s = { ...style, lineWidth: style.lineWidth * 0.9 };
  const curve = style.angles === 'curve';
  const red: P[] = curve ? [] : style.angles === 'rect' ? [{ x: 8, y: 66 }, { x: 70, y: 66 }, { x: 70, y: 34 }, { x: 150, y: 34 }] : [{ x: 8, y: 66 }, { x: 46, y: 66 }, { x: 78, y: 34 }, { x: 150, y: 34 }];
  const blue: P[] = [{ x: 96, y: 4 }, { x: 96, y: 92 }];
  const dR = curve ? 'M8 66 C 50 66, 60 34, 96 34 S 140 34, 150 34' : pathD(red, (i) => (i === 0 || i === red.length - 1 ? 0 : s.cornerRadius * 0.6));
  const dB = pathD(blue, () => 0);
  const hub: P = { x: 96, y: 34 };
  const mk = (p: P, color: string, dir: P): Mark => ({ p, line: color, color, dir, future: false });
  return (
    <svg viewBox="0 0 160 96" className="sample" style={{ background: style.background }}>
      <path d="M0 80 C 40 70, 80 92, 160 78 L160 96 L0 96 Z" fill={style.water} />
      <path d={dR} fill="none" stroke="#d6262b" strokeWidth={s.lineWidth} strokeLinecap="round" strokeLinejoin="round" />
      <path d={dB} fill="none" stroke="#1a6dd1" strokeWidth={s.lineWidth} strokeLinecap="round" />
      <Stop mark={mk({ x: 30, y: 66 }, '#d6262b', { x: 1, y: 0 })} style={s} side={{ x: 0, y: -1 }} code="R2" dim={false} />
      <Stop mark={mk({ x: 128, y: 34 }, '#d6262b', { x: 1, y: 0 })} style={s} side={{ x: 0, y: -1 }} code="R5" dim={false} />
      <Stop mark={mk({ x: 96, y: 70 }, '#1a6dd1', { x: 0, y: 1 })} style={s} side={{ x: 1, y: 0 }} code="B3" dim={false} />
      <Interchange marks={[mk({ x: hub.x - s.lineGap * 0.0, y: hub.y }, '#d6262b', { x: 1, y: 0 }), { ...mk({ x: hub.x, y: hub.y }, '#1a6dd1', { x: 0, y: 1 }), line: 'b' }]} style={s} dim={false} />
      <Badge at={{ x: 8, y: 80 }} color="#d6262b" text="1" style={s} future={false} size={11} />
      <text x={104} y={28} fontSize={11} fontFamily={style.font} fontWeight={style.hubWeight} fill={style.labelColor} stroke={style.halo} strokeWidth={2.6} paintOrder="stroke">{style.labelCase === 'upper' ? 'CENTRAL' : 'Central'}</text>
      <text x={24} y={56} fontSize={9.5} fontFamily={style.font} fontWeight={style.fontWeight} fill={style.labelColor} stroke={style.halo} strokeWidth={2.4} paintOrder="stroke">{style.labelCase === 'upper' ? 'PARK' : 'Park'}</text>
    </svg>
  );
};

const PresetCard: React.FC<{ p: Preset; on: boolean }> = ({ p, on }) => (
  <button type="button" className={`preset${on ? ' on' : ''}`} data-tip={p.hint} onClick={() => edit(`Style: ${p.name}`, (d) => { d.style = { ...p.style }; A.setAngles(d, p.style.angles); })}>
    <Sample style={p.style} />
    <span>{p.name}</span>
  </button>
);

const Color: React.FC<{ value: string; onChange: (v: string) => void; label: string }> = ({ value, onChange, label }) => (
  <label className="colorpick" data-tip={label}>
    <i style={{ background: value }} />
    <input type="color" value={value.length === 7 ? value : '#000000'} onChange={(e) => onChange(e.target.value)} aria-label={label} />
    <code>{value}</code>
  </label>
);

const DARK = { background: '#0e0f12', water: '#16303f', park: '#16301c', parkEdge: '#2f6b3c', ink: '#ecebe6', labelColor: '#ecebe6', halo: '#0e0f12' };
const LIGHT = { background: '#ffffff', water: '#d3ebf8', park: '#dcedcb', parkEdge: '#a9cf8a', ink: '#17181a', labelColor: '#17181a', halo: '#ffffff' };

export const StylePanel: React.FC = () => {
  const style = useBuilder((s) => s.doc!.style);
  useEffect(() => { PRESETS.forEach(ensurePresetFont); }, []);
  const set = <K extends keyof StyleSpec>(k: K, v: StyleSpec[K], label = 'Style') => edit(label, (d) => { (d.style as StyleSpec)[k] = v; }, `style|${String(k)}`);
  return (
    <div className="insp">
      <Group title="Start from a classic">
        <div className="presets">{PRESETS.map((p) => <PresetCard key={p.id} p={p} on={style.preset === p.id} />)}</div>
      </Group>

      <Group title="Angles" foot={ANGLES.find((a) => a.value === style.angles)?.tip}>
        <div className="row"><Segmented small value={style.angles} onChange={(v) => edit('Angles', (d) => A.setAngles(d, v))} options={ANGLES.map((a) => ({ value: a.value, label: a.label, tip: a.tip }))} /></div>
      </Group>

      <Group title="Lines">
        <Row label="Width"><Slider value={style.lineWidth} min={2} max={14} step={0.5} onChange={(v) => set('lineWidth', v)} /></Row>
        <Row label="Spacing" sub="Between lines sharing a track"><Slider value={style.lineGap} min={2} max={16} step={0.5} onChange={(v) => set('lineGap', v)} /></Row>
        <Row label="Corner radius"><Slider value={style.cornerRadius} min={0} max={40} step={1} onChange={(v) => set('cornerRadius', v)} /></Row>
        <Row label="Outline"><Switch on={!!style.casing} onChange={(v) => set('casing', v ? (style.dark ? '#000000' : '#ffffff') : null)} /></Row>
        <Row label="Unfinished lines"><Segmented small value={style.future} onChange={(v) => set('future', v)} options={[{ value: 'dim', label: 'Faint' }, { value: 'dashed', label: 'Dashed' }]} /></Row>
        <Row label="Line badges at the ends"><Segmented small value={style.terminusBadge} onChange={(v) => set('terminusBadge', v)} options={[{ value: 'roundel', label: 'Round' }, { value: 'square', label: 'Square' }, { value: 'none', label: 'None' }]} /></Row>
      </Group>

      <Group title="Stations">
        <Row label="Stop"><Segmented small value={style.station} onChange={(v) => set('station', v)} options={[{ value: 'metro', label: 'Dot' }, { value: 'tick', label: 'Tick' }, { value: 'dot', label: 'Black' }, { value: 'ring', label: 'Ring' }, { value: 'code', label: 'Box' }, { value: 'numring', label: 'Number' }]} /></Row>
        <Row label="Size"><Slider value={style.stationSize} min={1} max={8} step={0.2} onChange={(v) => set('stationSize', v)} /></Row>
        <Row label="Interchange"><Segmented small value={style.interchange} onChange={(v) => set('interchange', v)} options={[{ value: 'capsule', label: 'Capsule' }, { value: 'linked-rings', label: 'Rings' }, { value: 'dots', label: 'Dots' }, { value: 'ring', label: 'Circle' }]} /></Row>
        <Row label="Station numbers" sub="Line code + number, like Tokyo"><Switch on={style.codes} onChange={(v) => set('codes', v)} /></Row>
      </Group>

      <Group title="Names">
        <Row label="Typeface">
          <select className="field" value={fontOf(style.font)} style={{ fontFamily: style.font }} onChange={(e) => { ensurePresetFont({ id: e.target.value, name: '', hint: '', style, fontHref: gf(e.target.value) }); set('font', fontCss(e.target.value), 'Typeface'); }}>
            {FONTS.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </Row>
        <Row label="Size"><Slider value={style.labelSize} min={7} max={18} step={0.5} onChange={(v) => set('labelSize', v)} /></Row>
        <Row label="Weight"><Slider value={style.fontWeight} min={300} max={800} step={50} onChange={(v) => set('fontWeight', v)} /></Row>
        <Row label="Interchange weight"><Slider value={style.hubWeight} min={300} max={900} step={50} onChange={(v) => set('hubWeight', v)} /></Row>
        <Row label="Capitals"><Segmented small value={style.labelCase} onChange={(v) => set('labelCase', v)} options={[{ value: 'none', label: 'As typed' }, { value: 'upper', label: 'ALL CAPS' }]} /></Row>
        <Row label="Second language underneath"><Switch on={style.secondary} onChange={(v) => set('secondary', v)} /></Row>
      </Group>

      <Group title="Colours">
        <Row label="Dark map">
          <Switch on={style.dark} onChange={(v) => edit('Dark map', (d) => { Object.assign(d.style, v ? DARK : LIGHT, { dark: v }); if (d.style.casing) d.style.casing = v ? '#000000' : '#ffffff'; })} />
        </Row>
        <Row label="Background"><Color value={style.background} onChange={(v) => set('background', v)} label="Background" /></Row>
        <Row label="Water"><Color value={style.water} onChange={(v) => set('water', v)} label="Water" /></Row>
        <Row label="Parks"><Color value={style.park} onChange={(v) => set('park', v)} label="Parks" /></Row>
        <Row label="Ink (marks)"><Color value={style.ink} onChange={(v) => set('ink', v)} label="Ink" /></Row>
        <Row label="Names"><Color value={style.labelColor} onChange={(v) => set('labelColor', v)} label="Names" /></Row>
        <Row label="Name halo"><Color value={style.halo} onChange={(v) => set('halo', v)} label="Halo" /></Row>
      </Group>
    </div>
  );
};
