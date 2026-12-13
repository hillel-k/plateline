# Plateline (working name)

Self-hosted, mobile-first strength training companion. It builds a program for the equipment you have, tells you
what load and reps to aim for each set, learns from what you log, and can lean the program toward fixing rounded
shoulders. Your data stays on your own server. The engine (`packages/engine`) is pure TypeScript with no UI and no I/O.

The evidence behind the exercise choices is in `docs/EVIDENCE.md`, `docs/PROTOCOLS.md` and `docs/POSTURE_ALGORITHM.md`.
The progression numbers are my own design and are tunable in `packages/engine/src/config.ts`.

## Prototype (packages/web)

Clickable logging-screen prototype on the real engine: `npm run build -w @plateline/web` then open `docs/prototype.html` (single file). Nothing is saved.

## Engine (`packages/engine`)

| Module | What it does |
|---|---|
| `curve` | strength–endurance model `%1RM = 1/(1+r/k)`, per-set fatigue |
| `estimator` | Bayesian update from logged sets with a **strength trend**, a **same-day readiness offset** and **online fatigue learning**; caps, noise by RIR/reps/deload, absence, RIR-honesty drift |
| `lattice` | loadable weights: plates (+ per-side breakdown), stacks, dumbbells, **band stacks**, bodyweight + added load |
| `catalog` | equipment as data: `registerEquipmentKind`, gyms as selections, exercise→lattice resolution, "what would unlock the most exercises" |
| `solver` | prescribe the next set: heaviest feasible load, Weight Match, Expand Rep Range, **fix state** with verified options |
| `explain` | one-sentence "why this number" |
| `periodization` | RIR waves, set patterns, rep schemes across cycles, deload (volume or intensity) |
| `volume` | weekly hard sets per muscle (1.0 / 0.5 convention, configurable) |
| `warmup` | warm-up ramp snapped to loadable weights |
| `exercises.seed` | ~40 original exercise entries (names, patterns, muscle roles; no third-party text or media) |

Units are **kg only**. Equipment is open-ended: add a kind with `registerEquipmentKind` and the solver,
presets and exercise resolution pick it up.

## Develop

```
npm install
npm test          # unit, property (fast-check), golden scenarios, robustness vs. simulated lifters
npm run sim -w @plateline/engine   # prints the population comparison / sweeps (packages/engine/sim)
npm run typecheck
```

Every numeric default lives in `src/config.ts` and is tunable.

## How good are the prescriptions?

`test/robustness.test.ts` runs simulated lifters whose true physiology differs from the engine's model
(other curve shapes, fatigue rates, daily readiness noise, noisy or biased RIR, real strength gains) and
measures how close each set lands to its target RIR. Against the first version, sets landing 2+ reps too easy
fell from 43% to 7%, and fast-improving lifters went from 84% to 9%..
