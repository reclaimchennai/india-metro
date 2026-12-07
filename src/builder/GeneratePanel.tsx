import React from 'react';
import { useBuilder } from './store';
import { Btn, Group, Row, Segmented, Slider, Switch } from './ui';
import { Ico } from './icons';
import type { AngleSystem } from './engine/layout';
import { DEFAULT_GEN } from './generate';

export interface GenOpts { angles: AngleSystem; spacing: number; fisheye: number; fidelity: number; keepHeld: boolean }
export const loadGenOpts = (): GenOpts => {
  try { return { angles: 'oct', ...DEFAULT_GEN, keepHeld: true, ...JSON.parse(localStorage.getItem('builder.gen') ?? '{}') }; } catch { return { angles: 'oct', ...DEFAULT_GEN, keepHeld: true }; }
};
const save = (o: GenOpts) => { try { localStorage.setItem('builder.gen', JSON.stringify(o)); } catch { /* private mode */ } };

/** Centre zoom: slider 0..1 ↔ fisheye radius 100 km (none) .. 1 km (strong). */
const toFish = (v: number) => 100 * Math.pow(0.01, v);
const fromFish = (km: number) => Math.log(km / 100) / Math.log(0.01);

export const GeneratePanel: React.FC<{ opts: GenOpts; setOpts: (o: GenOpts) => void; onRun: (o: GenOpts) => void; onClose: () => void; narrow: boolean }> = ({ opts, setOpts, onRun, onClose, narrow }) => {
  const busy = useBuilder((s) => s.ui.generating !== null);
  const held = useBuilder((s) => s.doc!.held?.length ?? 0);
  const set = (p: Partial<GenOpts>) => { const o = { ...opts, ...p }; setOpts(o); save(o); };
  return (
    <div className={`popover gen${narrow ? ' sheetish' : ''}`} role="dialog" aria-label="Generate diagram" data-inset="right">
      <div className="pop-head">
        <Ico name="wand" size={20} />
        <b>Generate diagram</b>
        <button type="button" className="ib" onClick={onClose} aria-label="Close"><Ico name="x" size={18} /></button>
      </div>
      <p className="muted small">Builds a diagram from the real map: line ends, interchanges and real turns become key stations; the busy centre is enlarged; then every key station is nudged on the grid until lines run at clean angles, evenly spaced, with no crossings the city does not have.</p>
      <Group>
        <Row label="Angles"><Segmented small value={opts.angles} onChange={(v) => set({ angles: v })} options={[{ value: 'oct', label: '45°' }, { value: 'rect', label: '90°' }, { value: 'hex', label: '60°' }, { value: 'curve', label: 'Curves' }, { value: 'free', label: 'Free' }]} /></Row>
        <Row label="Station spacing" sub="Grid steps between stations"><Slider value={opts.spacing} min={0.8} max={2.6} step={0.1} onChange={(v) => set({ spacing: v })} fmt={(v) => v.toFixed(1)} /></Row>
        <Row label="Enlarge the centre" sub="Room for the dense core"><Slider value={fromFish(opts.fisheye)} min={0} max={1} step={0.02} onChange={(v) => set({ fisheye: toFish(v) })} fmt={(v) => (v < 0.05 ? 'off' : `${Math.round(v * 100)}%`)} /></Row>
        <Row label="Faithful to geography" sub="Low: tidy · High: true to the map"><Slider value={opts.fidelity} min={0} max={1} step={0.05} onChange={(v) => set({ fidelity: v })} fmt={(v) => `${Math.round(v * 100)}%`} /></Row>
        {held > 0 && <Row label="Keep stations I placed" sub={`${held} placed by hand`}><Switch on={opts.keepHeld} onChange={(v) => set({ keepHeld: v })} /></Row>}
      </Group>
      <div className="pop-actions">
        <Btn kind="gray" onClick={() => set({ angles: 'oct', ...DEFAULT_GEN })}>Defaults</Btn>
        <Btn kind="filled" icon="wand" disabled={busy} onClick={() => onRun(opts)}>{busy ? 'Drawing…' : 'Generate'}</Btn>
      </div>
    </div>
  );
};
