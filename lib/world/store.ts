'use client';

import { useSyncExternalStore } from 'react';
import type { World } from './engine';

// The one running scene, shared by the parts of the page that control it.

let world: World | null = null;
let hour = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export function setWorld(next: World | null) {
  world = next;
  emit();
}

/** Called as the palette moves; whole minutes only, to keep React quiet. */
export function setShownHour(next: number) {
  const rounded = Math.floor(next * 60 + 1e-6) / 60;
  if (rounded === hour) return;
  hour = rounded;
  emit();
}

export const useWorld = () => useSyncExternalStore(subscribe, () => world, () => null);
export const useShownHour = () => useSyncExternalStore(subscribe, () => hour, () => 0);

/** The hour asked for. The scene takes a moment to get there. */
export const useChosenHour = () => useSyncExternalStore(subscribe, () => Math.round((world?.hour ?? 0) * 20) / 20, () => 0);
export function chooseHour(next: number | 'now') {
  if (next === 'now') world?.goLive();
  else world?.setHour(next);
  emit();
}
