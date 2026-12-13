# Design brief: direction, page skeletons, style anchors

Read this while writing the Step 1 brief and choosing a layout family. Nothing here overrides a constraint the user gave.

## 1. The brief, filled in

Two worked examples, so the shape is clear.

```
Domain:           B2B fintech, expense management
Audience & tone:  finance leads, expert, time-poor; calm and exact
Mood:             trustworthy
Mode:             operate
Layout family:    app shell + summary strip + transactions table + drawer detail
Reference anchor: Linear's density, Mercury's restraint
```

```
Domain:           independent coffee roaster, direct sales
Audience & tone:  home brewers, first-time visitors; warm, tactile
Mood:             handmade
Mode:             persuade
Layout family:    full-bleed hero (product photo) + provenance strip + three-bag grid + one long-form story + subscribe block
Reference anchor: editorial food magazines, not a SaaS landing page
```

If the six lines read as generic ("modern, clean, minimal"), they are not a brief. Push each one to a decision.

## 2. Choosing the mode

The mode comes from what the screen asks the visitor to do, not from what the company sells. A fintech's marketing site is persuade. A fintech's app is operate. A fintech's help centre is read.

| If the surface is | Mode | Consequence |
|---|---|---|
| landing, pricing, launch, campaign | persuade | one idea per screen, real imagery, bold type, proof |
| app screen, dashboard, admin, settings | operate | density, scannability, familiar patterns, keyboard |
| docs, article, changelog, policy | read | measure, heading structure, quiet chrome, anchor links |
| portfolio, gallery, showcase | experience | artifact first, chrome recedes, restrained motion |

## 3. Page skeletons

Pick one, name it in the brief, then vary at least one section so it is not the stock version.

### Landing page (persuade)

1. **Hero**: the claim as a sentence, one supporting line, one primary action, and the product itself visible (screenshot, render, photo) - not an abstract gradient.
2. **Proof strip**: logos, a number, or a single named result. Real ones.
3. **How it works**: three steps, each with a visual, sequenced left to right.
4. **Deep feature**: one feature given a full section with a real interface shot.
5. **Objection block**: pricing, security, migration, or "what if I already use X".
6. **Close**: repeat the claim, one action, no new information.

Rules: the first screen belongs to the hero alone. No second section heading peeking into the fold. No caption under a hero image.

### App shell (operate)

1. **Chrome**: sidebar or top bar, five primary destinations at most, current location marked.
2. **Page header**: title, one-line purpose, primary action on the right.
3. **Summary strip**: three to four numbers that frame the table below. Not four identical cards - one number is larger.
4. **Workspace**: the table, list or canvas, occupying the fold.
5. **Detail**: drawer or page, opened from the workspace, never a modal for something with more than three fields.

Rules: the first screen is the workspace itself, not a slogan about it. Filters persist. Every list has empty, loading and error states.

### Dashboard (operate)

1. One headline metric, larger than the rest, with its trend and comparison period.
2. Three to five secondary metrics, each with a sparkline and a delta.
3. One main chart, full width, with a legend and direct labels.
4. A table for detail, sortable, exportable.

Rules: never a grid of eight equal KPI cards - the eye lands nowhere. Every number carries a period and a unit.

### Auth and onboarding (operate, one job)

1. Single column, max 420px, centred, one card.
2. Product mark, one heading, the fields, one primary button, one secondary path.
3. Errors under the field, never only at the top.
4. Progress shown when onboarding has more than two steps.

### Settings (operate)

Grouped sections with a sticky sub-nav, one save per section, destructive actions separated at the bottom with a confirm dialog that names the object.

### Docs and content (read)

Narrow measure (65-72ch), persistent sidebar index, in-page anchors on long pages, code blocks with copy, next/previous at the end.

## 4. Visual directions

Each direction is a starting point, not a filter. Name the one you chose in the brief.

| Direction | Cue | Palette | Type | Watch out |
|---|---|---|---|---|
| **Editorial** | magazine layout, large type, generous margins | warm off-white, ink, one saturated accent | high-contrast serif display + neutral sans | becomes a blog if the grid is not strict |
| **Swiss / precise** | grid, rules, left-aligned, no decoration | white, black, one red or blue | grotesque, tight tracking, big scale jumps | cold without warm neutrals |
| **Warm utilitarian** | tool that feels handmade | sand, clay, deep green | humanist sans, slightly loose leading | can read as dated if contrast is low |
| **Technical** | dense, monospaced metadata, visible structure | near-black surfaces, cool grey, one signal colour | grotesque + mono for data | illegible at small sizes on dark |
| **Soft product** | rounded surfaces, layered elevation, pastel | tinted greys, one pastel accent | geometric sans, medium weights | the default AI look; use only with a distinct accent and real content |
| **Brutalist** | raw, exposed, oversized | high-chroma blocks, hard borders | heavy grotesque, no radius | unusable for operate screens |
| **Quiet luxury** | lots of space, few elements, small type | bone, charcoal, muted metallic | light serif + tight sans caps | empty rather than restrained if content is thin |
| **Data-forward** | charts and numbers lead, chrome minimal | white or near-black, semantic data colours | tabular figures throughout | colour-only encoding breaks accessibility |

Anti-pattern: mixing two directions on one page. Pick one and let one element (type, or colour, or imagery) carry the personality.

## 5. Before you write markup

- The six brief lines are written down.
- The layout family is named and at least one section breaks the expected pattern.
- The token layer exists or is planned; no raw hex in components.
- The states each component owes are listed.
- The empty, loading and error copy is drafted, not left for later.

If any of these is missing, the next thing you write will be a default.
