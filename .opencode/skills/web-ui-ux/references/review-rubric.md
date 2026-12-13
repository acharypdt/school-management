# Review rubric

Read this when reviewing an interface, scoring your own work before delivery, or auditing a page that looks generated.

## 1. How to review

1. **Render before judging.** Screenshot at 390, 768 and 1440, both themes. Read the code only after you have looked at the result; the code will convince you things are fine.
2. **Click everything.** Confirm the state actually changed. A gate passes on a UI that is visibly broken.
3. **Score, do not editorialise.** Eight dimensions, 0-10 each. Anything under 7 is fixed before delivery, not noted.
4. **Separate objective from taste.** Contrast, target size, focus and overflow are measurable and are not opinions. Composition and mood are judgement; say so when you are judging.
5. **Never state a number you did not measure.** If you did not run a contrast check, write "not verified".

## 2. The eight dimensions

### Hierarchy (0-10)
- One element clearly leads the screen; the eye has a route.
- Display type at least 2.5x body, short, on an 18-24ch measure.
- Primary action unambiguous; no two competing primaries.
- Sections vary in weight rather than repeating one pattern.

### Typography (0-10)
- Five or six steps, consistent line-height per step.
- Measure 45-75ch; no orphaned single words on headings.
- Numbers tabular in tables and metrics.
- No more than two families, contrasting in kind.
- Body never under 14px, never under 16px for long reading.

### Colour (0-10)
- Neutrals carry the weight; one accent.
- Every colour is a token, no raw hex in components.
- Contrast 4.5:1 body, 3:1 large and UI boundaries, measured.
- Dark mode is a designed value set, not an inversion.
- Status never carried by colour alone.

### Spacing and rhythm (0-10)
- 4px rhythm throughout; grouping expressed by proximity.
- Equal left and right content edges; one container width.
- Section spacing consistent, not arbitrary per section.
- Radii from a set of three or fewer.

### Component states (0-10)
- All applicable states built: hover, focus-visible, active, disabled, loading, error, selected.
- Focus ring visible on every interactive element, at 2px with offset.
- Empty, loading and error states exist for every data surface.
- Overlays trap focus and restore it.

### Copy (0-10)
- Buttons are verb + object.
- Errors say what happened and what to do.
- No filler verbs, no lorem ipsum, no fake labels, no invented numbers.
- No emoji, no em dashes in UI copy.
- Sentence case, consistent voice.

### Accessibility (0-10)
- Keyboard path complete, no traps, skip link present.
- One `h1`, ordered headings, landmarks, labelled controls.
- Alt text on meaningful images, `alt=""` on decorative.
- Targets 24x24 minimum, 44x44 comfortable, 8px apart.
- Usable at 200% zoom and 320px width, no horizontal scroll.
- `prefers-reduced-motion` respected.

### Distinctiveness (0-10)
- It does not read as the default output of a component library.
- The brief's mood is visible in at least one decision (type, colour, imagery, layout).
- No item from the slop list below survives.

## 3. Slop tells

Each of these is a defect with a known fix. Scan for them explicitly.

| Tell | Why it reads as generated | Fix |
|---|---|---|
| Three or four identical equal-weight cards | no hierarchy, the eye lands nowhere | make one lead: larger, with real content, others subordinate |
| Everything centred | no grid, no tension | asymmetry on a real grid; left-align body |
| Repeated left-text/right-image rows | a template, not a page | vary the sequence; break it once with a full-bleed or stacked section |
| Heading that is just bold body text | no typographic scale | display at 2.5x+, tight tracking, short line |
| Drop shadow on every box | elevation used as decoration | flat by default, elevate only what floats |
| Pure `#000` on `#fff` | no colour decision made | off-black on tinted off-white |
| Two or more accent colours | no hierarchy in colour | one accent, neutrals do the work |
| Coloured border on one side only | decoration standing in for hierarchy | full hairline border or surface separation; status by icon plus text |
| Emoji as icons or bullets | the strongest machine-made signal | inline SVG in `currentColor`, or words |
| Em dashes and en dashes in UI copy | prose written by a model, not a designer | colon, comma, parentheses |
| Filler verbs: elevate, seamless, unlock, empower | says nothing | state the concrete outcome |
| Fake labels: "SECTION 01", "Feature One" | placeholder shipped | real headings |
| Native `<select>` with its own chevron | unstyled control in a styled page | custom trigger, keyboard parity |
| `outline: none` | accessibility removed for looks | visible focus ring from tokens |
| Placeholder used as the label | label disappears when needed | visible label above the field |
| Glassmorphism, gradients and blobs over real content | effect instead of design | real imagery, real data |
| Same card grid for every section | one component, many jobs | different layouts per job |
| Icon in a coloured circle above every heading | stock feature block | remove, or replace with a real visual |
| Infinite decorative animation | motion without meaning | motion only for state, entry, or spatial continuity |
| Invented testimonials, logos, statistics | fabrication | real content or an honest placeholder |

## 4. Severity

- **Blocking**: contrast failure, keyboard trap, missing label, horizontal scroll, unreadable text, fabricated data. Fix before delivery.
- **Major**: broken hierarchy, missing states, mobile layout patched on top of desktop, inconsistent tokens.
- **Minor**: rhythm irregularities, copy tone, one radius out of the set.

Fix blocking and major in one round, then re-look once. Do not loop render-fix-render more than twice; report what remains instead.

## 5. Delivery report

Close with:

- Direction in one sentence.
- Score out of 10 per dimension, or the three weakest if the list is long.
- What was verified: widths checked, states clicked, contrast measured.
- What was not verified and why (no browser, no data, no assets).
- What is out of scope or unfinished, named plainly.
