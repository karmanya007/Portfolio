'use client';

import { useEffect, useRef, useState } from 'react';
import type { Activity } from '@/lib/github';
import { World, type Title } from '@/lib/world/engine';
import { css } from '@/lib/world/palette';
import { chooseHour, setShownHour, setWorld, useWorld } from '@/lib/world/store';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/**
 * The canvas behind the page, and everything that steers it: scrolling, the
 * pointer, and dragging the sun. Sections marked `data-window` are see-through;
 * when none of them is on screen, the scene stops drawing.
 */
export default function Scene({ activity }: { activity: Activity }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handleRef = useRef<HTMLDivElement>(null);
  const world = useWorld();
  const [failed, setFailed] = useState(false);
  const [dragged, setDragged] = useState(false);
  const [week, setWeek] = useState<{ week: number; x: number; y: number } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const root = document.documentElement;
    let w: World | null = null;
    let gone = false;
    const cleanup: (() => void)[] = [];

    (async () => {
      const font = getComputedStyle(root).getPropertyValue('--font-display') || 'serif';
      await document.fonts.load(`100px ${font}`, 'Karmanya').catch(() => {});
      if (gone) return;
      try {
        w = new World(canvas, {
          weeks: activity.counts,
          font,
          reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
          onPalette(p, hour) {
            for (const k of ['top', 'horizon', 'glow', 'far', 'near'] as const) root.style.setProperty(`--${k}`, css(p[k]));
            setShownHour(hour);
          },
        });
      } catch (error) {
        console.warn('The scene could not start:', error);
        setFailed(true);
        return;
      }
      setWorld(w);
      root.dataset.scene = 'on';

      const ro = new ResizeObserver(w.resize);
      ro.observe(canvas);
      cleanup.push(() => ro.disconnect());

      const windows = [...document.querySelectorAll<HTMLElement>('[data-window]')];
      const diorama = document.getElementById('diorama');
      const onScroll = () => {
        const vh = innerHeight;
        let open: HTMLElement | null = null;
        for (const el of windows) {
          const r = el.getBoundingClientRect();
          if (r.bottom > 0 && r.top < vh) open = open && r.top > vh * 0.5 ? open : el;
        }
        w!.setPaused(!open || document.hidden);
        if (diorama) {
          const r = diorama.getBoundingClientRect();
          const p = -r.top / vh;
          const inside = r.bottom > 0;
          w!.explode = inside ? clamp((p + 0.45) / 0.6, 0, 1) : 0;
          root.toggleAttribute('data-apart', inside && w!.explode > 0.5);
          w!.turn = clamp(p / Math.max(1, r.height / vh - 1), 0, 1);
        }
        if (open) w!.setTitle((open.dataset.window as Title) || 'name');
        w!.wake();
      };
      addEventListener('scroll', onScroll, { passive: true });
      addEventListener('resize', onScroll);
      document.addEventListener('visibilitychange', onScroll);
      cleanup.push(() => {
        removeEventListener('scroll', onScroll);
        removeEventListener('resize', onScroll);
        document.removeEventListener('visibilitychange', onScroll);
      });
      onScroll();

      let from: { x: number; y: number; id: number; moved: number } | null = null;
      // `main` lets the pointer through except where there is paper, so
      // anything that is not in it is the scene itself.
      const free = (e: Event) => !(e.target as Element).closest?.('main, header, .orb');
      const move = (e: PointerEvent) => {
        w!.point(e.clientX, e.clientY, !(e.target as Element).closest?.('.stratum, header'));
        if (from?.id === e.pointerId && w!.explode > 0.5 && e.pointerType !== 'touch') {
          w!.orbit(e.movementX, e.movementY);
        }
        if (from) from.moved += Math.abs(e.movementX) + Math.abs(e.movementY);
        const hit = e.pointerType === 'mouse' && free(e) ? w!.weekAtPointer() : null;
        setWeek((old) => (old?.week === hit?.week ? old : hit));
      };
      const down = (e: PointerEvent) => {
        if (e.button || !free(e)) return;
        from = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: 0 };
        w!.point(e.clientX, e.clientY, true);
        if (w!.explode > 0.5 && e.pointerType !== 'touch') root.dataset.turning = '';
      };
      const up = (e: PointerEvent) => {
        if (from && e.type === 'pointerup' && from.moved < 8) w!.releaseLantern();
        if (e.pointerType === 'touch') w!.point(e.clientX, e.clientY, false);
        from = null;
        delete root.dataset.turning;
      };
      const leave = () => {
        w!.point(0, 0, false);
        setWeek(null);
      };
      addEventListener('pointermove', move, { passive: true });
      addEventListener('pointerdown', down);
      addEventListener('pointerup', up);
      addEventListener('pointercancel', up);
      root.addEventListener('pointerleave', leave);
      cleanup.push(() => {
        removeEventListener('pointermove', move);
        removeEventListener('pointerdown', down);
        removeEventListener('pointerup', up);
        removeEventListener('pointercancel', up);
        root.removeEventListener('pointerleave', leave);
      });
    })();

    return () => {
      gone = true;
      cleanup.forEach((f) => f());
      w?.destroy();
      setWorld(null);
      delete root.dataset.scene;
    };
  }, [activity]);

  // Keep the handle on whichever of the sun and moon is up.
  useEffect(() => {
    if (!world) return;
    const handle = handleRef.current!;
    let raf = 0;
    let held: 'sun' | 'moon' | null = null;
    const follow = () => {
      raf = requestAnimationFrame(follow);
      if (world.paused) return;
      const sun = world.orbAt('sun');
      const which = held ?? (sun.up ? 'sun' : 'moon');
      const at = which === 'sun' ? sun : world.orbAt('moon');
      handle.dataset.orb = which;
      handle.style.transform = `translate(${at.x}px, ${at.y}px)`;
      handle.style.visibility = world.plain && (at.up || held) ? 'visible' : 'hidden';
    };
    follow();
    const down = (e: PointerEvent) => {
      if (e.button) return;
      held = handle.dataset.orb as 'sun' | 'moon';
      handle.setPointerCapture(e.pointerId);
      world.sunHot = true;
      setDragged(true);
      e.preventDefault();
    };
    const move = (e: PointerEvent) => {
      if (!held) return;
      world.point(e.clientX, e.clientY, true);
      chooseHour(world.hourAtPointer(held));
    };
    const up = () => {
      held = null;
      world.sunHot = false;
      world.wake();
    };
    const hot = () => ((world.sunHot = true), world.wake());
    const cool = () => ((world.sunHot = !!held), world.wake());
    const events = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up, pointerenter: hot, pointerleave: cool } as const;
    for (const [k, f] of Object.entries(events)) handle.addEventListener(k, f as EventListener);
    return () => {
      cancelAnimationFrame(raf);
      for (const [k, f] of Object.entries(events)) handle.removeEventListener(k, f as EventListener);
    };
  }, [world]);

  const start = week && new Date(Date.parse(activity.from) + week.week * 7 * 86_400_000);
  const count = week ? activity.counts[week.week] : 0;

  return (
    <div className="scene" aria-hidden="true">
      <canvas ref={canvasRef} />
      {failed && <p className="scene-note">This browser has no WebGL 2, so the scene stays still.</p>}
      <div ref={handleRef} className="orb" data-dragged={dragged || undefined} style={{ visibility: 'hidden' }}>
        <span>Drag me</span>
      </div>
      {week && start && (
        <p className="week" style={{ left: week.x, top: week.y }}>
          <b>{count === 1 ? '1 contribution' : `${count} contributions`}</b>
          <br />
          week of {start.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}
        </p>
      )}
    </div>
  );
}
