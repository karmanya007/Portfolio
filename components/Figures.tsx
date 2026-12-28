'use client';

import { useEffect, useState } from 'react';
import { useWorld } from '@/lib/world/store';

/** How well 55 real scenes match the original renderer. */
export function Matches() {
  const groups = [
    { n: 38, label: 'SSIM 0.95 or better', cls: 'a' },
    { n: 11, label: '0.90 to 0.95', cls: 'b' },
    { n: 6, label: 'below 0.90', cls: 'c' },
  ];
  return (
    <figure className="matches">
      <div aria-hidden="true">
        {groups.flatMap((g) => Array.from({ length: g.n }, (_, i) => <i key={g.cls + i} className={g.cls} />))}
      </div>
      <figcaption>
        {groups.map((g) => (
          <span key={g.cls}>
            <i className={g.cls} aria-hidden="true" /> <b>{g.n}</b> {g.label}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

const PEAKS = [0.32, 0.5, 0.42, 0.78, 0.6, 1, 0.72, 0.86, 0.5, 0.62, 0.36];

/** The loop bug, replayed: the sum is right, the order of writes is not. */
export function HalfMountains() {
  const [fixed, setFixed] = useState(false);
  const k = fixed ? 1 : 0.5;
  const pts = PEAKS.flatMap((h, i) => [
    [i * 40, 150 - h * 130 * k],
    [i * 40 + 20, 150 - Math.min(h, PEAKS[i + 1] ?? h) * 82 * k],
  ]).slice(0, -1);
  return (
    <figure className="bug">
      <svg viewBox="0 0 400 160" role="img" aria-label={fixed ? 'Mountains at full height' : 'Mountains at half height'}>
        <circle cx="286" cy="58" r="30" className="sun" />
        <path className="range" d={`M0 160 L${pts.map((p) => p.join(' ')).join(' L')} L400 160 Z`} style={{ d: `path("M0 160 L${pts.map((p) => p.join(' ')).join(' L')} L400 160 Z")` } as React.CSSProperties} />
      </svg>
      <div className="pick" role="group" aria-label="Translation">
        <button type="button" aria-pressed={!fixed} onClick={() => setFixed(false)}>As translated</button>
        <button type="button" aria-pressed={fixed} onClick={() => setFixed(true)}>With the fix</button>
      </div>
      <figcaption>A sketch of the symptom, not a capture.</figcaption>
    </figure>
  );
}

/** Reports what the page's own renderer is doing, which here is nothing. */
export function Idle() {
  const world = useWorld();
  const [now, setNow] = useState<{ fps: number; cost: number } | null>(null);
  useEffect(() => {
    if (!world) return;
    const id = setInterval(() => setNow({ fps: world.paused ? 0 : world.fps, cost: world.cost }), 400);
    return () => clearInterval(id);
  }, [world]);
  if (!world || !now) return null;
  return (
    <figure className="idle">
      <p>
        <b>{now.fps}</b> frames a second
      </p>
      <figcaption>
        {now.fps === 0
          ? `This page, right now. The scene is behind solid paper, so it has stopped. While you could see it, it cost ${now.cost.toFixed(1)} ms of script a frame.`
          : 'This page, right now. Part of the scene is still in view; keep scrolling and it stops.'}
      </figcaption>
    </figure>
  );
}
