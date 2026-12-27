# mafy site

A 3D showcase and a one-product shop for mafy glasses. Upload everything in `dist/` to any https host. Opening `dist/index.html` from disk works too, except the try-on, which needs a real address.

- Showcase (`#showcase`): scrolling moves the camera, not the page.
- Shop (`#shop`): one frame, pick a colour, turn it, order through Instagram.
- Try-on (`#tryon`): the glasses on the visitor's face, live or on a photo. Runs on their device; no picture is uploaded.
  Tracking is Google's MediaPipe Face Mesh (`vendor/face_mesh`, Apache 2.0). Code: `src/tryon.js`.

## Make it yours
- `src/config.js`: product name, price, Instagram link and all colours. **These are placeholders.**
- `src/glasses.js`: the frame shape. It is modelled in code, not scanned from a real pair.
- `src/index.html`: the text. `src/main.js`: the camera shots, in `SHOTS`.
- `src/film.js` and `CUTS`, `PATH` in `src/main.js`: the opening film. `src/space.js`: the giant colour name that stands behind the glasses.

Rebuild with `npm install && npm run build`.

## The glasses

`src/shape.js` holds the outline. `npm run sculpt` turns it into `src/model.bin.js` with exact surfaces and baked shading; run it after changing the shape, then `npm run build`.
Studio lighting is a photographed studio from `vendor/studio` (public domain).

## Put it online

`vercel.json` is ready: on Vercel, import the repository, set the root directory to `mafy-site`, and deploy. Nothing needs building.
