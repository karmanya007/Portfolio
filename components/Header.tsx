'use client';

import Link from 'next/link';
import { clockLabel } from '@/lib/world/palette';
import { chooseHour, useChosenHour, useShownHour, useWorld } from '@/lib/world/store';

export default function Header() {
  const world = useWorld();
  const hour = useShownHour();
  const chosen = useChosenHour();
  const live = world?.live ?? true;

  return (
    <header className="bar">
      <nav aria-label="Main">
        <a href="#diorama">Diorama</a>
        <a href="#work">Work</a>
        <a href="#lab">Shaders</a>
        <a href="#contact">Contact</a>
        <Link href="/short">Short version</Link>
      </nav>
      {world && (
        <div className="clock">
          <button type="button" onClick={() => chooseHour('now')} aria-pressed={live} title="Set the scene to the time in India now">
            <time>{clockLabel(hour)}</time> <span>{live ? 'in India now' : 'back to now'}</span>
          </button>
          <input
            type="range"
            min={0}
            max={23.95}
            step={0.05}
            value={Math.min(chosen, 23.95)}
            onChange={(e) => chooseHour(+e.target.value)}
            aria-label="Hour of the day in the scene"
            aria-valuetext={clockLabel(chosen)}
          />
        </div>
      )}
    </header>
  );
}
