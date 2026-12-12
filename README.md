# Plateline (working name)

Self-hosted, mobile-first training app. This repo currently holds **M1: the engine**: pure TypeScript,
no UI, no I/O, so the same code can run on the phone (offline), on a server, and in tests.

Not affiliated with MacroFactor. See `docs/PLAN.md` for the design, the evidence labels
(OFFICIAL / COMMUNITY / YOUR DESIGN) and the open questions.

## Engine (`packages/engine`)

| Module | What it does |
|---|---|
| `curve` | strength–endurance model `%1RM = 1/(1+r/k)`, per-set fatigue |
| `estimator` | scalar Kalman update from logged sets; caps, noise by RIR/reps/deload, absence, fatigue learning, RIR-honesty drift |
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
npm test          # 77 tests: unit, property (fast-check), golden scenarios
npm run typecheck
```

Every numeric default lives in `src/config.ts` and is tunable.
