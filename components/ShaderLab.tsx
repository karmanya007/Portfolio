'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { EFFECTS, knobs, turnKnob } from '@/lib/world/effects';
import { useWorld } from '@/lib/world/store';

const TOKENS =
  /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|(\b\d*\.?\d+\b)|\b(const|float|int|bool|vec[234]|mat[234]|return|if|else|for|while|do|break|continue|true|false)\b|\b(scene|uv|t|res|mouse|effect)\b/g;

function highlight(code: string) {
  const out: React.ReactNode[] = [];
  let from = 0;
  for (const m of code.matchAll(TOKENS)) {
    out.push(code.slice(from, m.index));
    const kind = m[1] ? 'c' : m[2] ? 'n' : m[3] ? 'k' : 'u';
    out.push(<i key={m.index} className={kind}>{m[0]}</i>);
    from = m.index + m[0].length;
  }
  out.push(code.slice(from), '\n');
  return out;
}

/** Edits a GLSL effect that runs over the scene behind the page. */
export default function ShaderLab() {
  const world = useWorld();
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [preset, setPreset] = useState(0);
  const [on, setOn] = useState(true);
  const [code, setCode] = useState(EFFECTS[0].code);
  const [error, setError] = useState<string | null>(null);
  const colored = useMemo(() => highlight(code), [code]);

  // The effect belongs to this part of the page only.
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: '-25% 0px -25% 0px' });
    io.observe(box.current!);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!world) return;
    if (!near || !on) {
      world.setEffect(null);
      return;
    }
    const id = setTimeout(() => setError(world.setEffect(code)), 120);
    return () => clearTimeout(id);
  }, [world, near, on, code]);

  return (
    <div ref={box} className="lab">
      <div className="presets" role="group" aria-label="Effects">
        {EFFECTS.map((e, i) => (
          <button
            key={e.name}
            type="button"
            aria-pressed={on && preset === i}
            onClick={() => {
              setPreset(i);
              setCode(e.code);
              setOn(true);
            }}
          >
            {e.name}
          </button>
        ))}
        <button type="button" aria-pressed={!on} onClick={() => setOn(!on)}>
          Off
        </button>
      </div>
      <div className="knobs">
        {knobs(code).map((k) => (
          <label key={k.name}>
            <span>{k.name.toLowerCase()}</span>
            <input
              type="range"
              min={k.min}
              max={k.max}
              step={(k.max - k.min) / 200}
              value={k.value}
              onChange={(e) => setCode((c) => turnKnob(c, k.name, +e.target.value))}
            />
          </label>
        ))}
      </div>
      <div className="code">
        <div>
          <pre aria-hidden="true">{colored}</pre>
          <textarea
            id="shader"
            aria-label="Effect source, in GLSL"
            aria-describedby="shader-status"
            value={code}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            wrap="off"
            onChange={(e) => setCode(e.target.value)}
          />
        </div>
      </div>
      <p id="shader-status" role="status" className="status" data-bad={error ? '' : undefined}>
        {error ?? (on ? 'Running on the scene behind this panel.' : 'Off. Pick an effect to start again.')}
      </p>
    </div>
  );
}
