import React from 'react';
import type { ViewportState } from '@/src/editor/transforms/coordinates';

interface RulersProps {
  viewport: ViewportState;
  width: number;
  height: number;
}

function getTickStep(zoom: number): number {
  const raw = 64 / zoom;
  const steps = [5, 10, 25, 50, 100, 200, 500, 1000];
  for (const s of steps) {
    if (s >= raw) return s;
  }
  return 1000;
}

export const Rulers: React.FC<RulersProps> = React.memo(({ viewport, width, height }) => {
  const step = getTickStep(viewport.zoom);
  const startX = Math.floor(-viewport.panX / viewport.zoom / step) * step;
  const endX = Math.ceil((width - viewport.panX) / viewport.zoom / step) * step;
  const startY = Math.floor(-viewport.panY / viewport.zoom / step) * step;
  const endY = Math.ceil((height - viewport.panY) / viewport.zoom / step) * step;

  const hTicks: number[] = [];
  for (let x = startX; x <= endX && hTicks.length < 150; x += step) {
    hTicks.push(x);
  }

  const vTicks: number[] = [];
  for (let y = startY; y <= endY && vTicks.length < 150; y += step) {
    vTicks.push(y);
  }

  return (
    <>
      {/* Corner square */}
      <div className="pointer-events-none absolute top-0 left-0 z-20 h-5 w-5 border-b border-r border-neutral-200 dark:border-neutral-800 bg-white/95 dark:bg-neutral-900/95" />

      {/* Horizontal top ruler */}
      <div className="pointer-events-none absolute top-0 left-5 right-0 z-20 h-5 overflow-hidden border-b border-neutral-200 dark:border-neutral-800 bg-white/95 dark:bg-neutral-900/95 text-[10px] font-mono tabular-nums text-neutral-400 dark:text-neutral-500">
        {hTicks.map((val) => {
          const sx = val * viewport.zoom + viewport.panX - 20;
          if (sx < -40 || sx > width) return null;
          return (
            <div
              key={val}
              style={{ transform: `translateX(${sx}px)` }}
              className="absolute top-0 bottom-0 border-l border-neutral-300 dark:border-neutral-700 pl-1 pt-0.5 leading-none"
            >
              {val}
            </div>
          );
        })}
      </div>

      {/* Vertical left ruler */}
      <div className="pointer-events-none absolute top-5 left-0 bottom-0 z-20 w-5 overflow-hidden border-r border-neutral-200 dark:border-neutral-800 bg-white/95 dark:bg-neutral-900/95 text-[10px] font-mono tabular-nums text-neutral-400 dark:text-neutral-500">
        {vTicks.map((val) => {
          const sy = val * viewport.zoom + viewport.panY - 20;
          if (sy < -40 || sy > height) return null;
          return (
            <div
              key={val}
              style={{ transform: `translateY(${sy}px)` }}
              className="absolute left-0 right-0 border-t border-neutral-300 dark:border-neutral-700"
            >
              <span className="block -rotate-90 origin-top-left translate-y-4 pl-0.5 leading-none">
                {val}
              </span>
            </div>
          );
        })}
      </div>
    </>
  );
});

Rulers.displayName = 'Rulers';
