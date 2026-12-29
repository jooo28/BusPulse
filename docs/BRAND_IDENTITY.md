# BUSPULSE brand identity

| | |
|---|---|
| Name | `BUSPULSE`, always in capitals, one word, also in Bangla text |
| Tagline | `EVERY BUS. EVERY MOMENT.`, never translated |
| Category | Intelligent Bus Tracking & Mobility Platform |
| Market | Bangladesh, starting with Dhaka to Narsingdi |

## The idea

A bus on a road gives a pulse: a position every 30 seconds. The product shows that pulse honestly, so an old one never looks new. Two drawings come from this idea and carry the identity:

- **The route line.** A route pulled straight and drawn to scale, with the buses where they are now.
- **The signal strip.** One bar for each minute in which a bus was heard from.

## Mark

A bus, divided by the pulse of its own signal. It is lime on midnight, or one plain colour in empty states. While something loads, the two halves move apart and together.

| File | Use |
|---|---|
| `frontend/public/favicon.svg` | Browser tab. The source drawing |
| `frontend/public/icon-192.png`, `icon-512.png` | Home screen |
| `frontend/public/social.png` | Link previews, 1200 × 630 |
| `frontend/src/components/brand.tsx` | Mark and wordmark in the app |

If you change the drawing, change it in `favicon.svg`, `brand.tsx` and `index.html`, then run `node scripts/brand-assets.mjs`.

The wordmark is the name set in Archivo ExtraBold at 125% width, as text and not an image. Do not stretch it, outline it or put it on a photograph.

## Colour

Defined in `frontend/src/index.css`.

| Name | Light | Dark | Meaning |
|---|---|---|---|
| Midnight | `#131b38` | `#070b1b` | Navigation, footer, headlines in light |
| Signal lime | `#d2f34c` | `#d2f34c` | **Heard from now.** Live buses, the current page and the mark. Nothing else |
| Cobalt | `#2f49dc` | `#8d9dff` | Routes, charts, focus |
| Late orange | `#a63f00`, fill `#ffa05c` | `#ffb581`, fill `#ffa05c` | A delayed signal |
| Page / surface | `#eef0f6` / `#ffffff` | `#0c1126` / `#141b35` | Backgrounds |
| Text / quiet text | `#131b38` / `#535d7c` | `#e9ecf8` / `#a5afd0` | |
| Danger | `#b1202c` | `#ffa3a8` | Errors and deletion |

The dark theme is its own set of navy layers, with its own map treatment. It is not the light theme inverted.

A status is always a shape and a word as well as a colour: a filled dot, a dashed ring, a cross, a dotted ring.

## Type

- **Archivo** (variable width) for Latin. Display text uses 800 weight at 125% width; coordinates use 86%.
- **Anek Bangla** for Bangla, on a slightly larger scale with more line height. Bangla is never widened, because its letters lose their shape.
- Both are served with the app; no font service is contacted.

## Shape

Corners are 2 or 4 px. Rules and space separate things; cards do not. Only things that float above the page, such as map controls and dialogs, have a shadow. No gradients, glass or decorative images.

## Words

- Say what is true now, and say when something is not known: "Not known now", not "0 km/h".
- Use passengers' words: "Delayed", "Next stop", "Last seen near". Technical words stay in the admin panel.
- Do not promise arrival times, and do not call anything smart or AI-powered.
- Write Bangla as Bangla, not as translated English. Use Bangla digits, and put the part of the day first: দুপুর ৩:০৫.
