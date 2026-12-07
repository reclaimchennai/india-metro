import React, { useLayoutEffect, useRef, useState } from 'react';
import { Icon } from './Icon';

export interface StackItem { key: string; node: React.ReactNode }

const PEEK = 8;      // px each card behind shows below the one in front
const DEPTH = 2;     // cards shown behind the front one
const GAP = 6;

/**
 * Operator notices and alerts over the map, stacked like a phone's
 * notifications: the newest in front, the rest peeking out behind with a count.
 * A tap fans them out; the chevron folds them back. Every card is positioned
 * with a transform, so fanning out and folding are one smooth movement.
 */
export const NoticeStack: React.FC<{ items: StackItem[] }> = ({ items }) => {
  const [open, setOpen] = useState(false);
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const [heights, setHeights] = useState<number[]>([]);
  const n = items.length;
  const stacked = n > 1;
  const fanned = open || !stacked;

  // Measure each card's natural height (fonts and wording change it).
  useLayoutEffect(() => {
    const measure = () => setHeights((old) => {
      const next = refs.current.slice(0, n).map((r) => (r?.firstElementChild as HTMLElement | null)?.offsetHeight ?? 0);
      return next.length === old.length && next.every((h, i) => h === old[i]) ? old : next;
    });
    measure();
    const ro = new ResizeObserver(measure);
    refs.current.slice(0, n).forEach((r) => r?.firstElementChild && ro.observe(r.firstElementChild));
    return () => ro.disconnect();
  }, [n, items]);
  useLayoutEffect(() => { if (n < 2) setOpen(false); }, [n]);

  const tops: number[] = [];
  let y = 0;
  for (let i = 0; i < n; i++) { tops.push(y); y += (heights[i] ?? 0) + GAP; }
  const front = heights[0] ?? 0;
  const height = fanned ? Math.max(0, y - GAP) : front + Math.min(n - 1, DEPTH) * PEEK;

  return (
    <div className={`ribbon${stacked ? ' stacked' : ''}${open ? ' open' : ''}`} style={{ height }}>
      {items.map((it, i) => {
        const d = Math.min(i, DEPTH + 1);
        const style: React.CSSProperties = fanned
          ? { transform: `translateY(${tops[i] ?? 0}px)`, zIndex: n - i }
          : {
            transform: `translateY(${Math.min(i, DEPTH) * PEEK}px) scale(${1 - d * 0.045})`,
            opacity: i > DEPTH ? 0 : 1 - i * 0.18,
            zIndex: n - i,
            height: i ? front : undefined,
            pointerEvents: i ? 'none' : undefined,
          };
        return (
          <div
            key={it.key}
            ref={(el) => { refs.current[i] = el; }}
            className="ribitem"
            style={style}
            onClickCapture={(e) => {
              // Folded: the first tap fans the stack out instead of opening the front notice.
              if (stacked && !open) { e.preventDefault(); e.stopPropagation(); setOpen(true); }
            }}
          >
            {it.node}
            {stacked && !open && i === 0 && <span className="stackcount">+{n - 1}</span>}
          </div>
        );
      })}
      {stacked && (
        <button className={`stackfold${open ? ' on' : ''}`} style={{ transform: `translateY(${height + 6}px)` }}
          onClick={() => setOpen(false)} aria-label="Fold notices" tabIndex={open ? 0 : -1}>
          <Icon name="chevron-down" />
        </button>
      )}
    </div>
  );
};
