# Interface report

BUSPULSE has a new interface, built from the brand in [docs/BRAND_IDENTITY.md](docs/BRAND_IDENTITY.md). The earlier design system was removed, not recoloured. Screens are in [`screenshots/`](screenshots): the buses in them are test data, and everything else is real.

## From the old structure to the new one

| Part | Before | BUSPULSE |
|---|---|---|
| Navigation | Top bar with links | A midnight rail down the side with the name set vertically. Phones have a dock with four destinations at the thumb |
| Landing | Search box beside a map | The tagline at full width, then the route line with live buses, then the map edge to edge. Below: how it works, status meanings, the route, travel questions |
| Live tracking | A list panel beside the map; a panel to drag on phones | The map on top and a departures board below it. A chosen bus opens an inspector beside the map, or under it on phones |
| Route | No page of its own | A list of routes to scale, and a page with the line, the map, and stops with distances |
| Bus details | A column of facts and a stop list | Place and facts beside a wide map, then the bus on its route, a speed chart and a GPS log |
| Operations | Count tiles above a table | One large number with four measured lines that also filter, a board with an hour of signal, the route line, GPS activity |
| Admin | Tabs above tables | A split sign-in page, side navigation, forms in a panel from the right |
| Buses on the map | Number plates | Round markers: an arrow when live, a dashed square when delayed, pale when offline |
| Colour and type | Green plate, marigold, Geist | Midnight, signal lime, cobalt; Archivo at three widths |

## Answers to the final audit

| Question | Answer |
|---|---|
| Does it look like its own brand? | Yes. The mark, lime, wide type and route line appear on every page |
| Is it different from the original in more than colour? | Yes. The table above covers structure; no page kept its layout |
| Is it consistent? | One set of tokens, one status component, one board, one route line |
| Does it feel like a real tracking product? | The map and the live board come first, with real roads, distances and signal history |
| Is the information useful? | Every number comes from the API. Unknown values say so |
| Is mobile right? | Checked at 390 px on every page: own navigation, boards become blocks, forms fill the screen |
| Do both themes look deliberate? | Yes. The dark theme has its own layers and map treatment |
| Is the Bangla natural? | Written as Bangla, with Bangla digits and times. **A native speaker should still read it** |
| Are there template patterns? | No cards in rows, gradients, glass, badges above headings or invented statistics |
| Does every visible control work? | Yes. The browser tests use every kind of control, including map controls, sharing and forms |

## Found and fixed while reviewing screens

The first mark read as a shopping cart and was redrawn. Stops on the route line drifted when the window changed size. Stop names on the map collided with buses. Dark map tiles were too black to read. Bangla numbers were stretched. Definition lists had invalid markup, and phones had no page heading when a bus was open. All are fixed and checked again.

## Checks

| Check | Result |
|---|---|
| Accessibility (axe): 24 screens and dialogs, 2 themes, 2 languages, 2 widths | 0 violations in 192 scans |
| Sideways scrolling, clipped text and touch targets under 24 px at 1440, 1280, 768 and 390 px | None |
| Sideways scrolling in the browser tests at 320 to 1440 px | None |
| Browser tests | 20 of 20 pass |

## Limits

- Checked in Chromium only, with phone sizes emulated. Safari, Firefox and real phones were not tried.
- No screen reader was used.
- With the whole route on a small map, some stop names are hidden because the last stops are close together. Zooming in shows them, and the route line always lists all six.
- Place names come from OpenStreetMap, so a Bangla page can show an English road name.
