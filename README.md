# Particle Video

**Three.js experiment**

![Particle Video](preview.webp)

**Live:** https://aayushchouhan-ui.vercel.app/components/particle-video/

Any video turned into a 3D point cloud. Every point takes its colour from a video pixel and is pushed forward by its brightness.

## Controls

- Upload your own video (button or drag and drop)
- Tweakpane panel: particle density and count, point size and shape, depth, swirl, jitter, wave, animation speed
- Colour modes (video, mono, tint), brightness, additive glow, background
- Playback speed, pause, auto-rotate camera

## Built with

Three.js, webpack, Tweakpane, GLSL

## Run locally

```bash
npm install
npm start
npm run build   # production build
```

The sample clip is not in the repo. Put a `video.mp4` in `public/`, or build with `VIDEO_URL=<url>` to load it from a CDN.

## Part of UI Components

Shown with the rest of my effects at [aayushchouhan-ui.vercel.app](https://aayushchouhan-ui.vercel.app). The workflow in `.github/workflows/sync-ui-components.yml` rebuilds it there on every push to `main`.

---

By [Aayush Chouhan](https://github.com/aayushchouhan24)
