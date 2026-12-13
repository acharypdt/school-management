# Tokens and type

Read this when building the variable layer, choosing colour, setting a type scale, or handling dark mode and charts.

## 1. Structure

Three layers, in this order. Components only ever reference the third.

```
primitive     --gray-0 … --gray-12, --brand-100 … --brand-900   (raw values, never used directly)
semantic      --surface, --text-muted, --border-subtle, --danger (meaning, used by components)
component     --button-bg, --input-border                        (only when a component genuinely differs)
```

If a component needs a hex value, a semantic token is missing. Add the token instead.

## 2. Neutral ramp

Do not use pure black or pure white. Tint the ramp toward the accent's temperature - warm greys for editorial and handmade, cool greys for technical and data.

A usable 11-step ramp (warm):

```css
--gray-0:  #fbfaf8;  /* page background */
--gray-1:  #f4f2ee;  /* sunken, table stripes */
--gray-2:  #e6e2da;  /* borders, hairlines */
--gray-3:  #d2cdc3;  /* strong borders, disabled fill */
--gray-4:  #b5aea2;
--gray-5:  #948d81;  /* disabled text */
--gray-6:  #6f6960;  /* muted text - check contrast */
--gray-7:  #55504a;
--gray-8:  #3d3934;
--gray-9:  #2b2723;
--gray-10: #1b1815;  /* primary text */
--gray-11: #12100e;  /* darkest surface */
```

Contrast rules to design against: muted text on `--gray-0` needs 4.5:1, so `--gray-6` is usually the lightest safe muted text. Borders need 3:1 only when they are the sole boundary of an input - otherwise they can be `--gray-2`.

## 3. Semantic mapping

| Token | Light | Dark | Used for |
|---|---|---|---|
| `--surface` | `--gray-0` | `--gray-11` | page |
| `--surface-raised` | `#fff` | `--gray-9` | cards, popovers |
| `--surface-sunken` | `--gray-1` | `--gray-10` | wells, table head |
| `--text` | `--gray-10` | `--gray-1` | body |
| `--text-muted` | `--gray-6` | `--gray-5` | metadata, helper |
| `--border-subtle` | `--gray-2` | `--gray-8` | dividers |
| `--border-strong` | `--gray-3` | `--gray-7` | input outline |
| `--accent` | brand-600 | brand-400 | primary action, links |
| `--accent-hover` | brand-700 | brand-300 | hover |
| `--accent-soft` | brand-100 | brand-900 | selected row, badge |
| `--danger` | red-600 | red-400 | destructive |
| `--warning`, `--success`, `--info` | mid steps | lifted steps | status |

Status colour never carries meaning alone: pair it with an icon and a word.

## 4. Dark mode

- A second value set for the same names, toggled by a class or `prefers-color-scheme`. Never a CSS filter, never `invert()`.
- Do not simply reverse the ramp. In dark, surfaces separate by getting *lighter*, not darker: page `--gray-11`, raised `--gray-9`, overlay `--gray-8`.
- Desaturate accents by roughly 10-15% and lift them one or two steps; a brand colour that passes on white usually fails on near-black.
- Shadows barely read on dark. Use a 1px inner top highlight (`inset 0 1px 0 rgb(255 255 255 / 0.06)`) plus a border for elevation.
- Re-check every contrast pair in dark. Mid-greys fail there most often.

## 5. Type

### Scale

Five or six steps. A ratio between 1.2 (dense app) and 1.333 (editorial).

| Token | App (1.2) | Editorial (1.33) | Line-height | Use |
|---|---|---|---|---|
| `--text-xs` | 12px | 13px | 1.4 | metadata, table meta |
| `--text-sm` | 14px | 15px | 1.5 | secondary body, labels |
| `--text-base` | 16px | 17px | 1.55 | body |
| `--text-lg` | 20px | 24px | 1.35 | section lead |
| `--text-xl` | 24px | 32px | 1.2 | h2 |
| `--text-2xl` | 30px | 44px | 1.1 | h1 in app |
| `--text-3xl` | 36px | 64px | 1.02 | display, hero |

Rules: body never below 14px, never below 16px for long reading. Display at least 2.5x body. Letter-spacing goes negative as size grows (`-0.02em` at 32px+, `-0.04em` at display), and slightly positive for small caps and all-caps labels (`0.06em`).

### Families

One family for UI, optionally a second for display or data. Two is the maximum, and they must contrast in kind (serif + grotesque), not in weight (two grotesques read as a mistake).

Safe pairings by direction: grotesque display + neutral sans body (Swiss); high-contrast serif display + humanist sans (editorial); mono for numerals and metadata alongside any sans (technical); a single humanist sans at three weights (warm utilitarian).

### Numbers and data

`font-variant-numeric: tabular-nums` on any column of figures, any metric, any timer. Right-align numeric columns. Never centre numbers in a table.

## 6. Spacing and radius

- 4px rhythm; 8px between related controls, 16px inside a card, 24-32px between cards, 48-96px between sections.
- Pick three radii (4, 8, 14) and stop. Mixed radii on sibling elements look unbuilt. Full-pill buttons only when the direction supports it.
- Hairline borders are 1px at `--border-subtle`; do not use 2px+ borders as decoration.

## 7. Elevation

Three levels, tinted, low opacity:

```css
--shadow-1: 0 1px 2px rgb(20 18 15 / 0.06);          /* cards at rest */
--shadow-2: 0 4px 12px rgb(20 18 15 / 0.08);         /* hover, dropdowns */
--shadow-3: 0 12px 32px rgb(20 18 15 / 0.12);        /* modals, popovers */
```

Most things are flat. Elevation is for things that actually float above the page, and every elevated surface needs a border in dark mode.

## 8. Motion tokens

```css
--ease-out: cubic-bezier(0.2, 0, 0, 1);      /* entering, most UI */
--ease-in-out: cubic-bezier(0.4, 0, 0.2, 1); /* moving between two states */
--dur-fast: 140ms;   /* colour, opacity, press */
--dur-base: 220ms;   /* dropdown, tooltip, drawer start */
--dur-slow: 360ms;   /* page-level or large-surface movement */
```

Exit is faster than entry (roughly 60-70% of the duration). Never animate on scroll for its own sake; reveal-on-scroll needs a reason and must not hide content when reduced motion is on.

## 9. Charts

- A six-to-eight colour categorical palette, ordered so adjacent series differ in lightness, not only hue.
- Check the palette for colour-blind safety (deuteranopia first). Never encode meaning by hue alone: add direct labels, patterns, or a shape difference.
- Gridlines at `--border-subtle`, axis labels at `--text-muted` and 12px, no chart border, no 3D, no drop shadow.
- Every chart has a title that states the finding, a period, and a unit. Tooltips on hover and on keyboard focus.
