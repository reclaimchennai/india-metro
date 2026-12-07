import React, { useState } from 'react';
import { Btn, Group, Row } from './ui';
import { Ico } from './icons';
import { exportJSON, exportPNG, exportSVG, shareLink } from './exporter';
import { toast, useBuilder } from './store';

/** Save and share: images, the map file, and a link that opens it. */
export const ExportPanel: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const view = useBuilder((s) => s.ui.view);
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (k: string, fn: () => Promise<unknown> | unknown) => {
    setBusy(k);
    try { await fn(); } catch { toast('Could not export — try again'); }
    setBusy(null);
  };
  return (
    <div className="modal" role="dialog" aria-label="Export" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-card">
        <div className="pop-head"><Ico name="share" size={20} /><b>Export and share</b><button type="button" className="ib" onClick={onClose} aria-label="Close"><Ico name="x" size={18} /></button></div>
        <Group title="Picture" foot={view === 'geo' ? 'Pictures show the network as drawn now, on its plain background (without the street map). Switch to the diagram for a poster.' : 'The whole diagram, with its title and credits, fonts included.'}>
          <Row label="PNG image" sub="Sharp at poster size" icon="image" onClick={() => run('png', () => exportPNG(3))}>{busy === 'png' ? <i className="spinner" /> : undefined}</Row>
          <Row label="SVG vector" sub="For print and design apps" icon="image" onClick={() => run('svg', exportSVG)}>{busy === 'svg' ? <i className="spinner" /> : undefined}</Row>
        </Group>
        <Group title="Map file" foot="Everything — network, names, positions and style — in one file you can open again here.">
          <Row label="Download map file" sub=".metro.json" icon="file" onClick={() => run('json', exportJSON)} />
        </Group>
        <Group title="Link" foot="The whole map packed into the link itself — nothing is uploaded.">
          <Row label="Copy a link to this map" icon="link" onClick={() => run('link', async () => { const url = await shareLink(); await navigator.clipboard.writeText(url); toast(url.length > 60000 ? 'Link copied (it is long — a map file may travel better)' : 'Link copied'); })}>{busy === 'link' ? <i className="spinner" /> : undefined}</Row>
        </Group>
        <div className="pop-actions"><Btn kind="gray" onClick={onClose}>Done</Btn></div>
      </div>
    </div>
  );
};
