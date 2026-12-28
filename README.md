# karmanyasharma.vercel.app

My portfolio. The page is a paper diorama: nine flat sheets drawn back to front with hand-written WebGL 2, lit by the actual time of day in India.

![The scene at dusk](app/opengraph-image.png)

- **Drag the sun or moon** to change the hour. Every colour on the site follows, text panels included.
- **Fly the kite** with the cursor; click the sky for a lantern.
- **Scroll** and the scene comes apart into its sheets. Turn it, or switch sheets off.
- **Rewrite it** in the shader editor. It takes GLSL and runs as you type.
- The mountains are a year of my GitHub contributions.
- `/short` has the same facts on one plain, printable page.

## How it works

| File | What it does |
|---|---|
| `lib/world/art.ts` | Cuts each sheet once on a 2D canvas, as a mask: shape, shadow and tone, lit windows |
| `lib/world/shaders.ts` | Colours the masks every frame: sky, sun and moon, paper, points |
| `lib/world/engine.ts` | The renderer: camera, kite and tail physics, particles, visitors' effects |
| `lib/world/palette.ts` | The day as fourteen colour keys, mixed in OKLab |
| `lib/world/guard.ts` | Gives every loop in a visitor's shader a shared budget, so none can hang the GPU |
| `components/Scene.tsx` | Connects the renderer to scrolling and the pointer |
| `lib/github.ts` | Daily numbers from GitHub, with a snapshot to fall back on |

It stops drawing when the scene is covered or the tab is hidden, lowers its resolution on slow machines, and with *reduce motion* set draws only when something changes. Without WebGL 2 the page still reads normally.

## Running it

```sh
npm install
npm run dev
npm test          # palette contrast at every hour, loop guard, sliders
npm run typecheck
```

`GH_TOKEN` is optional. With it, the contribution mountains update daily; without it they use the snapshot in `lib/github.ts`.
