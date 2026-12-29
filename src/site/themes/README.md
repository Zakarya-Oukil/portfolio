# Themes and masks

- `registry.ts` lists the themes and decides which one shows.
- `<theme>/theme.ts` holds a theme's colours, words, lights and mask list.
- `<theme>/<mask>.ts` models one mask with the tools in `../hero/kit.ts`, in the pixel coordinates of the portrait photo.

To change colours or wording, edit `theme.ts`. To add a mask, write its file and add it to `masks`.
To add a theme, copy a folder, give it a new `id` and add it to `THEMES`. The admin lists it automatically.
Preview any combination with `?theme=<id>&mask=<id>`.

## The set (`scene` in `theme.ts`)

`key` lights the front, `rim` is the lamp behind, `cool` a faint one from the side. `haze` and `deep` colour the air and the dark,
`sign` is how bright the big word burns, `edge` colours the cut edge when the mask opens, `air` is `ash`, `rain` or `embers`.

## Building a mask

- Materials: `lacquer`, `satin`, `carbon`, `metal`, `rubber`, `glass`, `light`. Their last argument sets wear, scratches, dirt and so on.
- Parts: `shell`, `plate`, `strip`, `hub`, `screws`, `turned`, `folded` (a surface for horns and fins).
- `marks` paints stencils and engraved lines over the finished mask; `seat` moves it towards or away from the face;
  `tuck` hides the ears; `burn` opens it like burning paper instead of hexagons.
- Wrap parts that `update` moves in `live(...)`. Everything else is joined together for speed.

## How the picture is made (`../hero/`)

`stage.ts` runs the show. `person.ts` lights the photo, `finish.ts` gives masks wear, seams and shadows, `shards.ts` moves the pieces,
`studio.ts` holds the lights, `air.ts` the particles, `film.ts` the haze, glow and grain.
The portrait files in `public/hero` come from `node scripts/bake-hero.cjs`; the Fracture picture from `node scripts/bake-ember.cjs`.
