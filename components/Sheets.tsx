'use client';

import { useState } from 'react';
import { SHEETS } from '@/lib/world/engine';
import { useWorld } from '@/lib/world/store';

/** Switches for the nine sheets of the scene. */
export default function Sheets() {
  const world = useWorld();
  const [on, setOn] = useState(() => SHEETS.map(() => true));

  const focus = (i: number) => {
    if (!world) return;
    world.focus = i;
    world.wake();
  };

  return (
    <ol className="sheets" reversed onPointerLeave={() => focus(-1)}>
      {SHEETS.map((s, i) => ({ ...s, i }))
        .reverse()
        .map(({ name, note, i }) => (
          <li key={name}>
            <button
              type="button"
              aria-pressed={on[i]}
              onPointerEnter={(e) => e.pointerType === 'mouse' && focus(i)}
              onFocus={(e) => e.target.matches(':focus-visible') && focus(i)}
              onBlur={() => focus(-1)}
              onClick={() => {
                const next = on.with(i, !on[i]);
                setOn(next);
                if (world) {
                  world.visible[i] = next[i];
                  world.wake();
                }
              }}
            >
              <b>{name}</b> <span>{note}</span>
            </button>
          </li>
        ))}
    </ol>
  );
}
