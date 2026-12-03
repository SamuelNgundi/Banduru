# Banduru — Design System

## Vibe
- Newsprint comic-book editorial: a 1990s convention flyer printed on cheap paper, cut up and re-laid-out by a zine editor. Neo-brutalist structure, tactile print artifacts, anime-poster energy.

## Color
- Primary: #D62828
- On Primary: #FFFFFF
- Accent: #FFD400
- On Accent: #0B0B0B
- Background: #FFFDF3
- Foreground: #0B0B0B
- Muted: #EFE7D3
- Border: #0B0B0B
- Secondary: #F6EFDD

## Typography
- Heading: Archivo Black (family: 'Archivo Black', weight: 400, url: https://fonts.googleapis.com/css2?family=Archivo+Black&display=swap)
- Body: Space Grotesk (family: 'Space Grotesk', weight: 400, url: https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;700&display=swap)

## Visual Language
- Core visual signature: every surface is a printed panel — 3px ink border plus a hard offset shadow with zero blur; halftone dot fields and radial speed lines sit behind hero art; ticket stubs carry punched notches on a dashed perforation line; sticker badges are rotated 2–4° with a white die-cut edge.
- Material & depth: warm paper stock with a faint grain; depth comes only from stacked paper and hard shadows, never blur. A second print color (hero blue #1B4DFF) and a third (press green #1E8552) appear as small panel blocks, never as page fills.
- Containers & buttons: square corners, 3px ink outlines, buttons are rubber stamps — they translate 4px down-right and lose their shadow when pressed. Inputs are white paper wells with a 2px ink rule and a yellow focus halo.
- Layout rhythm: asymmetric editorial grid — one oversized feature panel per screen, tight supporting columns, oversized display headings that break across lines, generous paper margins between dense print blocks.

## Animation
- Entrance: panels rise 12px and fade in over 180ms with a stepped ease; staggered 40ms per sibling.
- Interaction: stamp buttons depress 4px on press; sticker badges tilt 2° on hover; quantity steppers snap in 90ms steps.
- Scroll / transition: route changes cross-fade in 160ms; the ticker strip scrolls continuously and freezes under reduced motion.

## Forbidden
- No blurred or soft shadows, no gradients as decoration.
- No pill-shaped cards or fully rounded buttons.
- No gray-on-paper body copy below 4.5:1 contrast.

## Additional Notes
- All user-visible copy is English.
- Admin area is an unauthenticated demo console; the UI states this explicitly.
- Print stylesheet strips chrome so ticket stubs print cleanly on A4.

## Vellum glass & motion (v2)

The site is printed on translucent vellum stacked over a comic page. Glass is a material here, not a
style: every frosted surface keeps the 3px ink border and the hard offset shadow, so it still reads
as print rather than generic frosted UI.

### Glass surfaces

| Utility | Use |
| --- | --- |
| `.glass-panel` | Primary frosted sheets: event cards, ticket stubs, form sections, sticky summaries |
| `.glass-panel-sm` | Small chips, info tiles, cart rows, stat cards |
| `.glass-panel-flat` | Frosted surface without a shadow |
| `.glass-ink` | Dark frosted receipt header with a red offset shadow |
| `.glass-accent` | Yellow frosted callout |

Rules:

- Fill is `hsl(var(--card) / 0.72)` with `backdrop-filter: blur(16px) saturate(1.2)`.
- Keep the ink border and hard shadow — never soften them.
- Glass is reserved for surfaces over the page atmosphere; never stack glass on glass.
- Print mode flattens every glass surface to white with no blur or shadow.

### Page atmosphere

`.page-atmosphere` is a fixed layer behind the content: three low-opacity ink washes (red, blue,
yellow) plus a slowly drifting halftone field. It gives the blur something to reveal and keeps the
paper from reading as flat white. Hidden in print, frozen under reduced motion.

### Motion

| Utility | Behaviour |
| --- | --- |
| `.enter` | One-shot fade + 20px rise on mount, staggered with inline `animationDelay` |
| `.reveal` / `Reveal` | IntersectionObserver fade + 18px rise, staggered by `delay` |
| `.lift` | Hover: 2px lift, shadow grows from 6px to 8px |
| `.card-sheen` | Diagonal light sweep across card art on group hover |
| `.float-slow` | 7s vertical bob for the hero season pass |
| `.page-enter` | 420ms fade + 10px rise on route change |

Timing: 420–900ms, `cubic-bezier(0.22, 1, 0.36, 1)`. Only the ticker, the atmosphere drift and the
hero float loop. Every animation is disabled under `prefers-reduced-motion: reduce`.
