# Motion Lab: art and animation style

The single source of truth for how Motion Lab looks. Shared drawing lives in `gfx.js`; each station draws its scene with it, and `art/game-night.js` builds the cover and the wide art from the same code (the TV runs the real Marble Maze).

## Look
- **Rendering:** 2D canvas, procedural. Static scenery (the maze board, the ballpark, the kart track, the slicing board) is baked once at 2× and blitted. Moving things are drawn live.
- **Reference style:** glossy toy lab: chunky plastic toys on a lit blueprint, in the spirit of Wii Sports and WarioWare.
- **Shape language:** round, chunky, friendly. Every object gets a dark ink edge (`#0a0f22`) and three tones from one light at the upper left (`gloss()` for balls, `glossFill()` for any path). Shadows mix toward a cool ink and highlights toward a warm white. Round things get a white shine spot.
- **Readability:** the player's object (marble, bat, slash, maraca, kart, blaster and its sight) is orange, and nothing else in a round is; pickups and medals are gold; danger is pink or red; scenery is calmer and behind the play layer.

## Scene look
- **Everything is a toy in the lab.** A scene stands on the blueprint (floor or back wall, `paintBlueprint()`) or on a moulded tray. No natural surfaces: no sky, soil, speckle or loose grass; a place is built as a plastic set.
- **Materials:** glossy plastic (toys, fruit, notes, phone), moulded plastic trays (panels), a blueprint sheet (backdrop).
- **Parts:** `plastic()` draws one: the ink edge plus the three-tone fill. A thing lying on the floor shows its thickness: the same shape in a darker shade under it, offset down (bricks, coins, home plate, the track).
- **Values:** lightest = text, the phone body and the shine spots; darkest = the ink edges. The backdrop sits mid-dark navy and is lit by a soft pool from the upper left.
- **Hero colour:** `#ff8a3d` orange on `#0f1630` navy: Play and selection, and the player's object in every station.
- **Surfaces:** `drawGrid()` is a baked gradient plus a light pool, with fine 40 px lines and brighter 160 px lines. `finish()` adds a vignette (0.26) and grain (overlay at 0.12) over every frame; during rounds it runs before the HUD so the HUD stays crisp.
- **Type:** display Lilita One (`font(900, …)`); everything else Rubik 700/900. Both are bundled in `assets/fonts/`.
- **UI objects:** `panel()` is a moulded tray: a drop shadow, ink edge, a body lit from the top, a bright top lip and a dark bottom lip. `panel(…, { flat: true })` gives the old flat card.
- **Light:** one light at the upper left. Things that turn (fruit, the maraca, the kart, the blaster) keep their light fixed: the body is shaded in world space (`plastic(…, { rot })`) and the details turn.

## Stations
| Station | Scene |
|---|---|
| Sensor Bench | moulded trays with sunk screens and a sunk dish for the level |
| Marble Maze | a tray with raised teal walls |
| Home Run Derby | a toy diorama: blueprint back wall, clouds on strings, moulded stands of peg people, a green plastic field with a clay-coloured tile. You are teal, the pitcher is pink |
| Fruit Slash | a blue slicing board with crates of spare fruit (shaded down, no arrows). A fruit is in the air from the first frame |
| Maraca Rhythm | a stage step with bulbs on the beat, a moulded lane |
| Kart Dash | snap-together track pieces on the lab floor, among bricks, cones and cogs |
| Blaster Range | a test bay with hazard-striped rails |

## Palette
| Role | Colour | Used on |
|---|---|---|
| Background | `#0f1630`, grid lines `rgba(120,150,255,0.09)` | backdrop |
| Hero | `#ff8a3d` | selection, marble, bat, slash, maraca, kart, blaster and sight |
| Accents | `#2ad1c9` teal, `#ff5c8a` pink, `#b6f04a` lime, `#a98bff` violet | stations, arcs |
| Reward | `#ffd23f` gold, medals bronze `#d98b4a` / silver `#c9d3ea` | gems, stars, scores, medals |
| Danger | `#ff4d5e` red, `#ff5c8a` pink | holes, misses, low time |
| Ink / text | `#0a0f22` / `#eef2ff` | edges / text |
