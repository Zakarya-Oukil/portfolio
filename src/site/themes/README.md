# Themes and masks

- `registry.ts` lists the themes and decides which one shows.
- `<theme>/theme.ts` holds a theme's colours, words, lights and mask list.
- `<theme>/<mask>.ts` models one mask with the tools in `../hero/kit.ts`, in the pixel coordinates of the portrait photo.

To change colours or wording, edit `theme.ts`. To add a mask, write its file and add it to `masks`.
To add a theme, copy a folder, give it a new `id` and add it to `THEMES`. The admin lists it automatically.
Preview any combination with `?theme=<id>&mask=<id>`.

## The set (`scene` in `theme.ts`)

`key` lights the front, `rim` is the lamp behind, `cool` a faint one from the side. `haze` and `deep` colour the air and the dark,
`sign` is how bright the big word burns, `edge` colours seams, sparks and cut edges, `air` is `ash`, `rain` or `embers`.

## Building a mask

- Materials: `lacquer`, `satin`, `carbon`, `metal`, `rubber`, `glass`, `pit`, `light`. Their last argument sets wear, scratches, dirt and so on. At most 16 per mask.
- Lamps: `light(colour, strength, beat)`. A beat can `breathe`, send a `comet` along the line, or make LED eyes (`leds`). `eye: true` lamps come on last.
- Parts: `shell`, `plate`, `strip`, `hub`, `screws`, `turned`, `folded` (a surface for horns and fins).
- `marks` paints stencils and engraved lines over the finished mask; `seat` moves it towards or away from the face; `tuck` hides the ears;
  `burn` opens it like burning paper under the pointer instead of hexagons.
- Coming off: by default every part folds around the head into the nearest ear `hub`, and parts across the middle are cut in two.
  `shatter: true` breaks the mask into splinters instead. Nothing needs to be animated by hand.

## How the picture is made (`../hero/`)

The page side is `stage.ts`: it measures, listens to the pointer and passes that on. Everything else runs in a worker (`worker.ts`),
so the page never waits for the graphics card. `?onpage` keeps it on the page, `?shaders` reports shader errors (both while developing).

| File | Does |
|---|---|
| `engine.ts` | runs the show: camera, pace, sharpness, start-up |
| `show.ts` | the timing of a mask going on and off |
| `person.ts`, `layers.ts` | the portrait: body, head and glasses laid over a modelled surface |
| `forge.ts` | joins a mask into one object and moves its parts |
| `finish.ts` | its wear, shadows, reflections and lamps |
| `shards.ts`, `sparks.ts` | what flies off |
| `studio.ts`, `air.ts`, `film.ts` | lights, particles, and haze, glow and grain |

At rest the portrait is the photo itself: light is only added for what a turn of the head changes.
`../hero/art/` holds the pictures: `body.webp`, `head.webp` and `glasses.webp` come from `node scripts/bake-hero.cjs`; the Fracture picture from `node scripts/bake-ember.cjs`.
The shirt is dyed black there; set `BLACK_SHIRT` to `false` in that script for the light blue one in the photo.

The hero is two canvases: a soft one for the room, at half the pace, and a sharp one for the figure. How sharp depends on the
computer: it is tried out once, remembered in the browser (`zak.hero.sharp`) and adjusted while running.

## Between the sections (`../v8/`)

`motion.ts` holds the scroll scenes and entrances, `Gate.tsx` the doors between pages. Only transforms and opacity are animated.
