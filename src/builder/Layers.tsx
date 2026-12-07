import React from 'react';
import { useBuilder } from './store';
import { lerp } from '../core/geometry';
import { geoToMap, metresPerUnit } from './engine/frame';

/**
 * Overlays drawn with the network (map units): walking catchments round the
 * selected station on the real map. City data layers (population, land use,
 * buses) are MapLibre layers under the network — see data/layers.ts.
 */
export const Layers: React.FC<{ t: number }> = ({ t }) => {
  const doc = useBuilder((s) => s.doc)!;
  const sel = useBuilder((s) => s.ui.selection);
  const on = useBuilder((s) => s.ui.layers.catchment !== false);
  if (!on || t < 0.02 || sel.kind !== 'station') return null;
  const st = doc.city.stations[sel.id];
  if (!st?.geo) return null;
  const g = geoToMap(doc.frame, st.geo[0], st.geo[1]);
  const p = lerp(g, g, t);
  const mpu = metresPerUnit(doc.frame, st.geo[0]);
  const rings = [500, 1000];
  return (
    <g className="cv-catch" opacity={t}>
      {rings.map((r) => <circle key={r} cx={p.x} cy={p.y} r={r / mpu} className={`catch r${r}`} />)}
    </g>
  );
};
