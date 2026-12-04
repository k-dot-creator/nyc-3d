# NYC 3D

A small, self-contained Three.js scene of New York City: a procedural
Manhattan with a real day/night cycle, hand-built landmarks, traffic on the
avenues, and a cinematic camera flight around the island.

Everything is generated in code — there are no model or texture assets to
download. Buildings, streets, water, sky and the city glow are all procedural.

## Running it

```bash
npm install
npm run dev        # http://localhost:5173
```

```bash
npm run build      # type-check + bundle into dist/
npm run preview    # serve the production build
```

## Controls

| Key | Action |
| --- | --- |
| drag | orbit the camera |
| wheel | zoom |
| `1` | resume the cinematic flight |
| `2` | jump to midday |
| `3` | jump to night |
| `4`–`9` | fly to a landmark (Empire State, Chrysler, One WTC, Brooklyn Bridge, Central Park, Statue of Liberty) |
| space | pause / resume the clock |

## URL parameters

Useful for linking to a particular view:

| Parameter | Effect |
| --- | --- |
| `?t=18.5` | start at a given hour of the day (0–24, wraps) |
| `?pause=1` | freeze the clock |
| `?cam=orbit` | skip the cinematic flight and start in free orbit |

For example, `?t=18.5&pause=1&cam=orbit` opens a still golden-hour frame
looking at the skyline.

## Layout of the code

```
src/
  main.ts             entry point
  scene/
    CityScene.ts      owns the renderer, lights, frame loop and HUD
    cycle.ts          the 24h clock: sun/moon direction and blend factors
    sky.ts            sky dome, stars, clouds
    water.ts          harbour + Central Park pond
    layout.ts         shared world coordinates (island, grid, park)
    city.ts           assembles the island: platforms, sidewalks, park, city
    buildings.ts      procedural towers, window shader, aviation beacons
    landmarks.ts      Empire State, Chrysler, One WTC, Liberty, Brooklyn Bridge
    traffic.ts        cars and street lamps
    cameraRig.ts      cinematic flight, landmark flights, orbit controls
    post.ts           bloom, vignette, grain
```

## How the day/night cycle works

`cycle.ts` is pure state — hours in, blend factors out. It knows nothing
about lights or materials.

The sun rides an arc that clears the horizon at 06:00 and sets at 18:00.
Everything else is derived from its elevation:

- `dayFactor` drives the sky gradient, the sun light and the fog distance.
- `duskFactor` is the warm band around sunrise and sunset.
- `darkness` drives the moon, the stars and the street lamps.
- `windowLight` is separate from `darkness`: office lights come on after
  the sun is down, not while it is still on the horizon.

The cycle runs at 0.05 in-world hours per second, so a full day takes eight
minutes.

## Notes on the rendering

- **Windows** are a shader effect on the building material: a procedural
  grid in world space, with a per-window hash deciding whether it is lit and
  what colour temperature it is. The pattern fades out via `fwidth` once a
  window cell is smaller than a pixel, which keeps distant towers from
  shimmering.
- **Buildings** are merged into a handful of draw calls. Each tower is a
  stack of shrinking tiers, coloured per district, with rooftop clutter
  (water tanks, AC units, masts, spires) merged in as detail geometry.
- **The city glow** comes from pools of lamplight on the road, added
  additively and faded in with the darkness factor.
- **Water** is a shader plane with distance-damped swell, so the fine waves
  do not alias into a moiré grid at grazing angles.

## Deploying

`.github/workflows/deploy.yml` builds the site and publishes `dist/` to
GitHub Pages on every push to `main`.
