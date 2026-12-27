# mafy site

A 3D showcase and a one-product shop for mafy glasses. Open `dist/index.html` in a browser, or upload that one file to any host.

- Showcase (`#showcase`): scrolling moves the camera, not the page.
- Shop (`#shop`): one frame, pick a colour, turn it, order through Instagram.

## Make it yours
- `src/config.js`: product name, price, Instagram link and all colours. **These are placeholders.**
- `src/glasses.js`: the frame shape. It is modelled in code, not scanned from a real pair.
- `src/index.html`: the text. `src/main.js`: the camera shots, in `SHOTS`.

Rebuild with `npm install && npm run build`.
