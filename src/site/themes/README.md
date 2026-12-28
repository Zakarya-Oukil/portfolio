# Themes and masks

- `registry.ts` lists the themes and decides which one shows.
- `<theme>/theme.ts` holds a theme's colours, words and mask list.
- `<theme>/<mask>.ts` models one mask with the tools in `../hero/kit.ts`, in the pixel coordinates of the portrait photo.

To change colours or wording, edit `theme.ts`. To add a mask, write its file and add it to `masks`.
To add a theme, copy a folder, give it a new `id` and add it to `THEMES`. The admin lists it automatically.
Preview any combination with `?theme=<id>&mask=<id>`.
