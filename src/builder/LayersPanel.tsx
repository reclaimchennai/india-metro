import React, { useEffect, useState } from 'react';
import { useDoc } from './docctx';
import { edit, setUI, useBuilder } from './store';
import { Group, Row, Slider, Switch, Btn } from './ui';
import { Ico } from './icons';
import { CHENNAI_LAYERS } from './data/layers';
import { dataCity, loadManifest, type Manifest } from './data/chennai';

/** What is drawn under and around the network. */
export const LayersPanel: React.FC = () => {
  const doc = useDoc();
  const ui = useBuilder((s) => s.ui);
  const city = dataCity(doc);
  const [man, setMan] = useState<Manifest | null>(null);
  useEffect(() => { if (city) loadManifest().then(setMan); }, [city]);
  const toggle = (id: string, v: boolean) => setUI((u) => ({ layers: { ...u.layers, [id]: v } }));
  const groups = [...new Set(CHENNAI_LAYERS.map((l) => l.group))];
  const anyOn = CHENNAI_LAYERS.some((l) => ui.layers[l.id]);
  return (
    <div className="insp">
      <Group title="On every map">
        <Row label="Walking distance rings" sub="500 m and 1 km round the selected station" icon="compass">
          <Switch on={ui.layers.catchment !== false} onChange={(v) => toggle('catchment', v)} />
        </Row>
        <Row label="Landmark pictures" icon="image"><Switch on={doc.style.landmarks} onChange={(v) => edit('Landmarks', (d) => { d.style.landmarks = v; })} /></Row>
        <Row label="Grid on the diagram" icon="grid"><Switch on={ui.grid} onChange={(v) => setUI({ grid: v })} /></Row>
      </Group>

      {city ? (
        <>
          {ui.view !== 'geo' && anyOn && (
            <div className="callout">
              <Ico name="globe" size={18} />
              <span>Planning layers show on the real map.</span>
              <Btn small onClick={() => setUI({ view: 'geo' })}>Show</Btn>
            </div>
          )}
          {groups.map((g) => (
            <Group key={g} title={g}>
              {CHENNAI_LAYERS.filter((l) => l.group === g).map((l) => (
                <React.Fragment key={l.id}>
                  <Row label={l.label} sub={l.note} icon={l.icon}>
                    <Switch on={!!ui.layers[l.id]} onChange={(v) => { toggle(l.id, v); if (v && ui.view !== 'geo') setUI({ view: 'geo' }); }} />
                  </Row>
                  {ui.layers[l.id] && l.legend && (
                    <div className="legend"><span>{l.legend.labels[0]}</span><i style={{ background: `linear-gradient(90deg, ${l.legend.colors.join(',')})` }} /><span>{l.legend.labels[1]}</span></div>
                  )}
                  {ui.layers[l.id] && (l.id === 'landuse' || l.id === 'landuse-proposed') && man && (
                    <div className="lu-legend wide">{man.grids.landuse.classes?.map((k) => <span key={k.id}><i style={{ background: k.color }} />{k.label}</span>)}</div>
                  )}
                </React.Fragment>
              ))}
            </Group>
          ))}
          <Group title="Layer strength">
            <div className="row"><Slider value={ui.layerOpacity} min={0.2} max={1} step={0.05} onChange={(v) => setUI({ layerOpacity: v })} fmt={(v) => `${Math.round(v * 100)}%`} /></div>
          </Group>
          {man && <p className="muted small pad">{man.sources.join(' · ')}</p>}
        </>
      ) : (
        <Group title="Planning data">
          <div className="row"><span className="row-label muted">Population, land use, buildings and bus layers are ready for Chennai. Here you have the street map, water, parks and landmarks.</span></div>
        </Group>
      )}
    </div>
  );
};
