import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Ico, type IcoName } from './icons';

/**
 * Small native-feeling controls (iOS Human Interface Guidelines): grouped
 * lists, segmented controls with a sliding thumb, switches, sliders, sheets
 * with detents, and hover tips that name each control and its key.
 */

export const IconBtn: React.FC<{
  icon: IcoName; tip?: string; kbd?: string; onClick?: () => void; active?: boolean; disabled?: boolean;
  className?: string; size?: number; label?: string; id?: string; badge?: number;
}> = ({ icon, tip, kbd, onClick, active, disabled, className, size = 20, label, id, badge }) => (
  <button id={id} type="button" className={`ib${active ? ' on' : ''}${label ? ' wl' : ''}${className ? ` ${className}` : ''}`} onClick={onClick} disabled={disabled}
    data-tip={tip} data-kbd={kbd} aria-label={tip ?? label} aria-pressed={active}>
    <Ico name={icon} size={size} />
    {label && <span>{label}</span>}
    {!!badge && <i className="badge">{badge > 99 ? '99+' : badge}</i>}
  </button>
);

export const Btn: React.FC<{
  children: React.ReactNode; onClick?: () => void; kind?: 'plain' | 'tinted' | 'filled' | 'danger' | 'gray'; icon?: IcoName; tip?: string;
  disabled?: boolean; full?: boolean; small?: boolean; id?: string;
}> = ({ children, onClick, kind = 'tinted', icon, tip, disabled, full, small, id }) => (
  <button id={id} type="button" className={`btn ${kind}${full ? ' full' : ''}${small ? ' small' : ''}`} onClick={onClick} disabled={disabled} data-tip={tip}>
    {icon && <Ico name={icon} size={small ? 16 : 18} />}
    <span>{children}</span>
  </button>
);

export function Segmented<T extends string>({ value, options, onChange, id, small }: {
  value: T; options: { value: T; label?: string; icon?: IcoName; tip?: string }[]; onChange: (v: T) => void; id?: string; small?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current?.querySelector<HTMLButtonElement>(`[data-v="${CSS.escape(value)}"]`);
    if (el) setThumb({ x: el.offsetLeft, w: el.offsetWidth });
  }, [value, options.length]);
  return (
    <div ref={ref} id={id} className={`seg${small ? ' small' : ''}`} role="tablist">
      {thumb && <i className="seg-thumb" style={{ transform: `translateX(${thumb.x}px)`, width: thumb.w }} />}
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" data-v={o.value} aria-selected={o.value === value} className={o.value === value ? 'on' : ''}
          onClick={() => onChange(o.value)} data-tip={o.tip}>
          {o.icon && <Ico name={o.icon} size={small ? 15 : 17} />}
          {o.label && <span>{o.label}</span>}
        </button>
      ))}
    </div>
  );
}

export const Switch: React.FC<{ on: boolean; onChange: (v: boolean) => void; label?: string }> = ({ on, onChange, label }) => (
  <button type="button" role="switch" aria-checked={on} aria-label={label} className={`sw${on ? ' on' : ''}`} onClick={() => onChange(!on)}><i /></button>
);

export const Slider: React.FC<{ value: number; min: number; max: number; step?: number; onChange: (v: number) => void; onDone?: () => void; fmt?: (v: number) => string }> = ({ value, min, max, step = 0.1, onChange, onDone, fmt }) => {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="sl">
      <input type="range" min={min} max={max} step={step} value={value} style={{ ['--p' as string]: `${pct}%` }}
        onChange={(e) => onChange(Number(e.target.value))} onPointerUp={onDone} onKeyUp={onDone} />
      <output>{fmt ? fmt(value) : value}</output>
    </div>
  );
};

export const Group: React.FC<{ title?: React.ReactNode; foot?: React.ReactNode; children: React.ReactNode; id?: string }> = ({ title, foot, children, id }) => (
  <section className="grp" id={id}>
    {title && <h3>{title}</h3>}
    <div className="grp-body">{children}</div>
    {foot && <p className="grp-foot">{foot}</p>}
  </section>
);

export const Row: React.FC<{ label: React.ReactNode; icon?: IcoName; children?: React.ReactNode; onClick?: () => void; sub?: React.ReactNode; tip?: string; chevron?: boolean; danger?: boolean }> = ({ label, icon, children, onClick, sub, tip, chevron, danger }) => {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className={`row${onClick ? ' tap' : ''}${danger ? ' danger' : ''}`} onClick={onClick} data-tip={tip} type={onClick ? 'button' : undefined}>
      {icon && <span className="row-ico"><Ico name={icon} size={18} /></span>}
      <span className="row-label">{label}{sub && <small>{sub}</small>}</span>
      {children !== undefined && <span className="row-ctl">{children}</span>}
      {chevron && <Ico name="chevron-right" size={16} className="row-chev" />}
    </Tag>
  );
};

/** Bottom sheet with three resting heights; drag the grabber or the header to move it. */
export const Sheet: React.FC<{ open: boolean; onClose: () => void; children: React.ReactNode; header?: React.ReactNode }> = ({ open, onClose, children, header }) => {
  const [detent, setDetent] = useState<'half' | 'full'>('half');
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y0: number; h0: number; t0: number } | null>(null);
  const [dy, setDy] = useState(0);
  useEffect(() => { if (open) setDetent('half'); }, [open]);
  const H = typeof window !== 'undefined' ? window.innerHeight : 800;
  const heights = { half: Math.round(H * 0.46), full: Math.round(H - 64) };
  const onDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = { y0: e.clientY, h0: heights[detent], t0: performance.now() };
  };
  const onMove = (e: React.PointerEvent) => { if (drag.current) setDy(e.clientY - drag.current.y0); };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    const v = (e.clientY - d.y0) / Math.max(1, performance.now() - d.t0);
    const h = d.h0 - (e.clientY - d.y0) - v * 180;
    setDy(0);
    if (h < heights.half * 0.55) onClose();
    else setDetent(h > (heights.half + heights.full) / 2 ? 'full' : 'half');
  };
  const h = heights[detent] - dy;
  return (
    <div ref={ref} className={`sheet${open ? ' open' : ''}${dy ? ' dragging' : ''}`} style={{ height: Math.max(80, h) }} data-inset="bottom">
      <div className="sheet-head" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <i className="grabber" />
        {header}
      </div>
      <div className="sheet-body">{children}</div>
    </div>
  );
};

/** Hover tips for every control with data-tip (desktop pointers only). */
export const Tips: React.FC = () => {
  const [tip, setTip] = useState<{ text: string; kbd?: string; x: number; y: number; below: boolean } | null>(null);
  useEffect(() => {
    if (!matchMedia('(hover: hover)').matches) return;
    let timer = 0, current: Element | null = null;
    const over = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const el = (e.target as Element).closest?.('[data-tip]');
      if (el === current) return;
      current = el;
      clearTimeout(timer);
      setTip(null);
      if (!el) return;
      timer = window.setTimeout(() => {
        const r = el.getBoundingClientRect();
        const below = r.top < 90;
        setTip({ text: el.getAttribute('data-tip')!, kbd: el.getAttribute('data-kbd') ?? undefined, x: r.left + r.width / 2, y: below ? r.bottom + 8 : r.top - 8, below });
      }, 380);
    };
    const hide = () => { clearTimeout(timer); current = null; setTip(null); };
    document.addEventListener('pointerover', over);
    document.addEventListener('pointerdown', hide, true);
    window.addEventListener('blur', hide);
    return () => { document.removeEventListener('pointerover', over); document.removeEventListener('pointerdown', hide, true); window.removeEventListener('blur', hide); };
  }, []);
  if (!tip) return null;
  const x = Math.max(12, Math.min(window.innerWidth - 12, tip.x));
  return (
    <div className={`tip${tip.below ? ' below' : ''}`} style={{ left: x, top: tip.y }} role="tooltip">
      {tip.text}{tip.kbd && <kbd>{tip.kbd}</kbd>}
    </div>
  );
};

export interface MenuItem { label: string; icon?: IcoName; onClick: () => void; danger?: boolean; kbd?: string; disabled?: boolean }
/** iOS context menu: a blurred list that springs open where it was asked for. */
export const Menu: React.FC<{ x: number; y: number; items: (MenuItem | null)[]; title?: string; onClose: () => void }> = ({ x, y, items, title, onClose }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x, y });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    setPos({ x: Math.max(8, Math.min(window.innerWidth - w - 8, x)), y: Math.max(8, Math.min(window.innerHeight - h - 8, y)) });
  }, [x, y]);
  useEffect(() => {
    const close = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    setTimeout(() => document.addEventListener('pointerdown', close), 0);
    window.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close); window.removeEventListener('keydown', esc); };
  }, [onClose]);
  return (
    <div ref={ref} className="menu" style={{ left: pos.x, top: pos.y }} role="menu">
      {title && <div className="menu-title">{title}</div>}
      {items.map((it, i) => it ? (
        <button key={i} type="button" role="menuitem" className={it.danger ? 'danger' : ''} disabled={it.disabled} onClick={() => { onClose(); it.onClick(); }}>
          <span>{it.label}</span>
          {it.kbd && <kbd>{it.kbd}</kbd>}
          {it.icon && <Ico name={it.icon} size={17} />}
        </button>
      ) : <hr key={i} />)}
    </div>
  );
};

/** Text that edits in place (title, names): commits on Enter or blur. */
export const InlineText: React.FC<{ value: string; onChange: (v: string) => void; className?: string; placeholder?: string; dir?: 'rtl' | 'ltr'; lang?: string; id?: string }> = ({ value, onChange, className, placeholder, dir, lang, id }) => (
  <input id={id} className={`itext${className ? ` ${className}` : ''}`} value={value} placeholder={placeholder} dir={dir} lang={lang} spellCheck={false}
    onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur(); }} />
);
