---
name: web-ui-ux-design
description: "Design and review the UI/UX of web applications and Flutter apps: visual direction, layout, design tokens, components and their states, interaction and motion, UX copy, accessibility and responsive behaviour. Use when building a new page, screen, dashboard, web app or Flutter/Material 3 screen, when choosing colour, type or spacing systems, when redesigning an existing interface, or when auditing an interface for usability, accessibility and a generated, template-like look."
---

# Web UI/UX Design

A working method for web application interfaces that look intentional and are usable. It covers the decisions that come before markup, the rules that hold while building, and the check that runs before delivery.

**Use it when** the task changes how something looks, reads, moves or is interacted with: a new page or screen, a dashboard, an app shell, a component, a design system, a visual refresh, a UI review.

**Skip it when** the work is invisible: API design, database schemas, backend logic, infrastructure, non-visual refactors. A change the user has already specified exactly (a copy tweak, a named colour swap) is a direct edit, not a design task.

## The one rule

Decide, then build. Almost every generated-looking interface comes from starting in the code editor and letting defaults decide composition. Write the brief first (Step 1), build to it, then look at the rendered result.

## Step 0: read the request

Extract, in this order:

1. **Surface** - what kind of screen: marketing or landing, app screen, dashboard or admin tool, docs or content, portfolio or showcase, auth or onboarding, settings, mobile app screen.
2. **Job** - what the person is there to finish. One sentence.
3. **Constraints already given** - brand, palette, fonts, framework, component library, existing code. These win over your taste. Do not quietly replace a stated direction with a safer one; redirecting a clear brief toward your own preferences is failure. A screenshot or mockup is the strongest constraint of all: reproduce it before you improve it, using `references/screenshot-to-ui.md`.
4. **Open points** - if two readings lead to different work (polish vs redesign, new page vs restyle, prototype vs production code), ask one question before building. Everything else: decide, then state the assumption in one line.

Refinement preserves. Redesign replaces. Pick one deliberately and say which you are doing. Half-polishing a look you intend to replace is the worst outcome.

## Step 1: the brief block

Write these six lines into the reply before any markup, then build to them.

```
Domain:           fintech | dev tool | healthcare | commerce | media | education | ...
Audience & tone:  expert vs first-time; calm vs energetic; premium vs utilitarian
Mood:             the one adjective the result must earn ("precise", "warm", "expensive")
Mode:             persuade | operate | read | experience
Layout family:    the section sequence you will use, varied per section
Reference anchor: an archetype or named system to aim at
```

If a line cannot be filled, that is the thing to ask about, not the thing to improvise. Generating first is where generated-looking work comes from.

## Step 2: mode decides ambition

Read the mode from the surface, not the product.

| Mode | The person is there to | What leads | Ambition shows as |
|---|---|---|---|
| **Persuade** | decide and act (landing, marketing, pricing) | the claim and the proof | bold, distinct work with a point of view |
| **Operate** | finish a task (app, dashboard, tool) | the data and the controls | precision, density, restraint |
| **Read** | understand something (docs, articles) | the text | structure for comprehension |
| **Experience** | be inside the work (portfolio, gallery) | the artifact | chrome recedes, the work is the interface |

Patterns the visitor already knows earn their place in Operate and Read. In Persuade they are the thing to avoid.

## Step 3: foundations before components

Never style a component before the tokens exist. One theme, one source of truth: every page renders from the same variable layer imported once at the app root. No per-page palette, no hardcoded hex, px or timing inside components.

- **Colour by intent, not by hue.** Name tokens for meaning (`surface`, `surface-raised`, `text-muted`, `border-subtle`, `accent`, `danger`), not for appearance (`blue-500`). A destructive action wears the destructive token everywhere it appears, trigger and confirm dialog both. A blue Delete is a bug.
- **Neutrals carry the weight, one accent at a time.** Two competing accents means no hierarchy.
- **Type scale of five or six steps**, base 16px, body line-height 1.5, display at least 2.5x body, measure 45-75 characters, headings tight (1.1-1.25).
- **Spacing on a 4px rhythm** (4, 8, 12, 16, 24, 32, 48, 64). Space groups related things closer than unrelated ones; that gap is what creates hierarchy.
- **Depth is mostly flat.** One elevation model, three levels at most, shadows low-opacity and tinted, never black at 40%.
- **Motion tokens**: two or three durations (fast 120-160ms for state, base 200-240ms for entry, slow 300-400ms for large movement) and one easing family. Never one duration for everything.

Starter token layer, adapt to the project's naming:

```css
:root {
  /* neutral ramp, warm-tinted; never pure #000 on #fff */
  --gray-0: #fbfaf8; --gray-1: #f2f0ec; --gray-2: #e4e0d9;
  --gray-3: #c8c2b8; --gray-6: #6b655c; --gray-9: #2a2622; --gray-12: #14120f;

  --surface: var(--gray-0);
  --surface-raised: #ffffff;
  --surface-sunken: var(--gray-1);
  --text: var(--gray-12);
  --text-muted: var(--gray-6);
  --border-subtle: var(--gray-2);
  --border-strong: var(--gray-3);
  --accent: #2f5d50;          /* one accent */
  --accent-contrast: #ffffff;
  --danger: #a3372c;
  --success: #2f6b3f;
  --focus-ring: 0 0 0 2px var(--surface), 0 0 0 4px var(--accent);

  --font-sans: "Inter", system-ui, sans-serif;
  --text-xs: 0.75rem; --text-sm: 0.875rem; --text-base: 1rem;
  --text-lg: 1.25rem; --text-xl: 1.75rem; --text-2xl: 2.5rem; --text-3xl: 4rem;

  --space-1: 4px;  --space-2: 8px;  --space-3: 12px; --space-4: 16px;
  --space-6: 24px; --space-8: 32px; --space-12: 48px; --space-16: 64px;

  --radius-sm: 4px; --radius-md: 8px; --radius-lg: 14px;
  --shadow-1: 0 1px 2px rgb(20 18 15 / 0.06);
  --shadow-2: 0 4px 12px rgb(20 18 15 / 0.08);
  --shadow-3: 0 12px 32px rgb(20 18 15 / 0.12);

  --ease: cubic-bezier(0.2, 0, 0, 1);
  --dur-fast: 140ms; --dur-base: 220ms; --dur-slow: 360ms;

  --container: 1200px; --measure: 68ch;
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 1ms !important; transition-duration: 1ms !important; }
}
```

Dark mode is a second value set for the same tokens, not a filter and not an inverted ramp. Check contrast again in dark; mid-greys fail there more often than in light.

## Step 4: layout and composition

- **One thing leads.** Every screen has a first place for the eye, and it is not a four-card grid of equal weight. Asymmetry on a real grid beats everything centred.
- **Display type is display type.** A heading that is only bold body text is not a heading. At least 2.5x body, short, on an 18-24ch measure.
- **Vary the rhythm.** The same left-text/right-image row repeated down a page reads as a template. Name your section sequence in the brief and break it once.
- **Equal left and right content edges.** Ragged container widths are the fastest way to look unbuilt.
- **Mobile is the base.** Base styles are the phone layout; wider screens layer on with `min-width`. A desktop-first stylesheet where mobile is patched afterwards is a bug. Use `max-width` only for a genuine narrow refinement.
- **No horizontal scroll** at any width from 320px up. Long words, tables and code blocks get `overflow-wrap`, a scroll container, or a different layout, never a stretched page.
- **Density follows mode.** Operate screens can run 12-14px metadata and 32px rows; Persuade screens need air and one idea per screen.

Page archetypes and full skeletons: `references/design-brief.md`.

## Step 5: components and their states

Every interactive element ships its states, not just the resting one:

**default, hover, focus-visible, active, disabled, loading (if async), error (if input), selected (if selectable).**

A button that passes at rest can fail on hover. The eighth state is not optional when the thing can be selected.

- **Forms**: visible label above the field (placeholder is never the label), helper text where the format is not obvious, error message directly under the field naming what to do, one primary action per form, autocomplete attributes on identity fields.
- **Tables and dashboards**: numbers right-aligned with tabular figures, header sticky on scroll, row hover, sortable columns visibly marked, one empty state that explains the next action.
- **Navigation**: five items or fewer in the primary set, current location always visible, back always works, deep links survive a refresh.
- **Overlays**: a dialog for a short confirm, a drawer for a side task, a page for anything with more than three fields. Trap focus, restore it on close, Escape closes.
- **Three states you always owe**: empty, loading and error, for every list, table, card group and page.

Component-level detail: `references/components-and-states.md`.

## Step 6: interaction and motion

- Motion carries meaning: it shows where something came from, what changed, or what is now the focus. Decoration that loops forever is not motion design.
- Animate `transform` and `opacity`. Animating `width`, `height`, `top` or `left` costs a layout pass on every frame.
- Hover micro-interactions stay small: a card lifts 2px, an image zooms to 1.02 inside its frame, an underline draws, a button steps down on press.
- Feedback is instant, never 0ms. A pressed state appears within ~100ms even when the result takes longer; past 300ms, show progress.
- Honour `prefers-reduced-motion` by removing movement, not by removing the state change.

## Step 7: UX copy

- Buttons are verb + object: "Save changes", "Create invoice". Never "Submit", "OK", "Click here".
- Errors say what happened and what to do next, in the interface's voice, without blame. "That email is already registered. Sign in instead."
- Sentence case for labels, headings and buttons. Title Case Everywhere is a template tell.
- No filler: elevate, seamless, unlock, empower, revolutionise, next-generation, "take it to the next level". Say the thing.
- No emoji anywhere: not as an icon, a bullet, a status dot or decoration. Use an inline SVG icon in `currentColor`, or words.
- No em dash or en dash in UI copy. Colon, comma or parentheses.
- No lorem ipsum, no fake labels ("SECTION 01", "Feature One"), no invented statistics or testimonials in a shipped interface.

## Step 8: the gate (numbers, not opinions)

Run these before delivery. If you cannot measure one, write "not verified" rather than claiming it.

- **Contrast**: 4.5:1 for body text, 3:1 for text at 24px+/19px bold and for icons, borders of inputs and focus indicators.
- **Focus**: every interactive element reachable by Tab, visible focus ring at least 2px with 2px offset, never `outline: none` without a replacement.
- **Targets**: 24x24px minimum, 44x44px comfortable, 8px apart.
- **Keyboard**: no trap outside modals, Escape closes overlays, arrow keys work in menus and listboxes, skip link to main content.
- **Semantics**: one `h1`, heading levels in order, landmarks (`header`, `nav`, `main`, `footer`), `alt` on meaningful images and `alt=""` on decorative ones, labelled form controls, `aria-live` on async results.
- **Zoom**: usable at 200% and at 320px width with no horizontal scroll.
- **Motion**: `prefers-reduced-motion` respected.
- **Performance of the interface**: images in WebP/AVIF with width and height set (CLS under 0.1), lazy-load below the fold, no layout thrashing on scroll.

## Step 9: look at it, then score it

Gates pass while a UI is still visibly broken, so render the result and look at it: 390px, 768px, 1440px, both themes if there is a dark mode. Click every control and confirm the state actually changed. Fix what one look shows before looking again.

Then score it 0-10 on eight dimensions and fix anything under 7: hierarchy, typography, colour, spacing and rhythm, component states, copy, accessibility, and how generic it looks.

The rubric and the full slop-tells list: `references/review-rubric.md`.

## Step 10: deliver

Report in a few lines:

- what was built, and the direction in one sentence;
- what was verified (screenshots taken, widths checked, contrast measured) and what was not;
- what is out of scope or unfinished, listed plainly. A partial output is a broken output, so deliver complete files and all the pieces asked for.

## Hard bans

These are defects, not starting points.

- Three or four identical equal-weight cards as the whole page.
- Everything centred; no asymmetry anywhere.
- The same left-text/right-image row repeated down the page.
- A heading that is only bold body text.
- A drop shadow on every box.
- Pure `#000` on pure `#fff`.
- More than one accent colour.
- A coloured border on one side only of a card, alert, toast or callout. Use a full hairline border or surface separation, and carry status with icon plus text, never colour alone.
- Emoji as icons. Em dashes in UI copy. Filler marketing verbs.
- A native `<select>` left to draw its own chevron against the edge. Use a button trigger with a custom chevron, inner padding from tokens, and full keyboard parity (typeahead, arrows, Home/End, Escape, `aria-expanded` that toggles something visible).
- `outline: none` with nothing in its place.
- Placeholder text used as the only label.
- Lorem ipsum or invented data in anything that ships.

## Reference map

| Read it when | File |
|---|---|
| Writing the brief, choosing a page skeleton or a visual direction | `references/design-brief.md` |
| Building the token layer, colour scales, type scale, dark mode, charts | `references/tokens-and-type.md` |
| Building forms, tables, navigation, overlays, empty and loading states | `references/components-and-states.md` |
| Reviewing an interface, scoring it, or auditing a generated-looking page | `references/review-rubric.md` |
| Building in Next.js: server/client split, fonts, images, Tailwind tokens, forms | `references/stack-nextjs.md` |
| Building in Reflex: `rx.theme` palette, Radix steps, responsive lists, states | `references/stack-reflex.md` |
| Building in Flutter: ThemeData tokens, LayoutBuilder breakpoints, Semantics, states | `references/stack-flutter.md` |
| Widget-level Flutter polish: scrolling, text fields, images, dates, taps | `references/flutter-ui-details.md` |
| Matching a screenshot or mockup, or changing one element of an existing screen | `references/screenshot-to-ui.md` |

Read one reference at the moment it is needed, not all of them up front.
