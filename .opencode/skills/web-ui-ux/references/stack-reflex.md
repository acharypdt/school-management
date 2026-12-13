# Reflex stack notes

Read this when the project is a Reflex app (Python that compiles to React). The method in SKILL.md is unchanged; this file says where each design decision lands in Reflex code.

## 1. What changes and what does not

Reflex is Python components that compile to React, styled with a Python dict of CSS-shaped props (`bg_color`, `font_size`, `padding`). The design work is identical: brief, mode, tokens, hierarchy, states, contrast, responsive. What changes is that there is no stylesheet to hand-edit and no raw CSS in the component, so the token layer lives in Python and in the Radix theme.

Two consequences worth stating up front:

- Style values are CSS strings in a dict: `padding="16px"`, `font_size="0.875rem"`. Keep them coming from named constants, not typed inline at each call site.
- The component set is Radix Themes. It already ships hover, focus, disabled and ARIA. Restyle it through `color_scheme`, `variant`, `size` and `radius`; do not rebuild its behaviour.

## 2. The token layer

Three places, in this order:

**a. The theme node.** One `rx.theme` on the app, never per page:

```python
app = rx.App(
    theme=rx.theme(
        appearance="light",      # "light" | "dark" | "inherit"
        accent_color="teal",     # exactly one accent
        gray_color="sand",       # tint the neutrals toward the accent's temperature
        radius="medium",         # "none" | "small" | "medium" | "large" | "full"
        scaling="100%",          # global density knob
        panel_background="translucent",
        has_background=True,
    ),
)
```

`accent_color` and `gray_color` replace the whole palette. That is the single biggest design decision in a Reflex app: pick the accent for the brief's mood, pick the grey for its temperature (warm sand/clay for editorial and handmade, cool slate/gray for technical and data).

**b. The Radix colour scale, used by step.** `rx.color("gray", 3)` returns `var(--gray-3)`. The 12 steps have fixed jobs, so colour stays semantic even though the name is a scale:

| Step | Job |
|---|---|
| 1-2 | page and sunken backgrounds |
| 3-5 | component backgrounds (card, hover, selected) |
| 6-8 | borders, dividers, focus ring |
| 9-10 | solid fills: primary button, badge |
| 11-12 | text: 11 is muted body, 12 is high-contrast |

So `color=rx.color("gray", 11)` for muted text, `border=f"1px solid {rx.color('gray', 6)}"`, `bg_color=rx.color("accent", 3)` for a selected row. Never a hex in a component.

**c. Named constants for everything the theme does not own.** Type, spacing and motion are not in `rx.theme`, so define them once in a module and import them:

```python
# ui/tokens.py
TEXT = {"xs": "0.75rem", "sm": "0.875rem", "base": "1rem",
        "lg": "1.25rem", "xl": "1.75rem", "2xl": "2.5rem"}
SPACE = {"1": "4px", "2": "8px", "3": "12px", "4": "16px",
         "6": "24px", "8": "32px", "12": "48px", "16": "64px"}
LEADING = {"tight": "1.15", "snug": "1.3", "body": "1.55"}
RADIUS = {"sm": "6px", "md": "10px", "lg": "16px"}
```

Components import from there. A `font_size="13px"` typed inline is the Reflex version of a raw hex.

## 3. Typography

The theme sets colours and radii, not fonts. Set the family once on the app and the scale through the constants above:

```python
app = rx.App(
    style={"font_family": "'Inter', system-ui, sans-serif"},
    theme=rx.theme(accent_color="teal", gray_color="sand"),
)
```

- Headings: `rx.heading("...", as_="h2", size="6", weight="medium")`. Use `as_` for the semantic level and `size` for the visual step, and keep them consistent with the document outline (one `h1` per page, no skipped levels).
- Body: `rx.text(..., size="3")` for default, with `color=rx.color("gray", 11)` for secondary text.
- Numbers in tables and metrics: `style={"font_variant_numeric": "tabular-nums"}`.

## 4. Spacing and density

- Use the `SPACE` constants for `padding`, `gap` and `margin`, so the 4px rhythm holds across components.
- `scaling` on `rx.theme` is the app-wide density dial; use it before hand-tuning paddings. Operate screens can run tighter scaling than a marketing page.
- Radix `spacing="4"` props (grid, flex, stack) are already on the same rhythm.

## 5. Responsive

Mobile first: the first value in a responsive list is the phone layout.

```python
rx.box(padding=["16px", "24px", "48px"])          # base, sm, md upward
rx.text("...", font_size=rx.breakpoints(initial="1rem", md="1.125rem"))
rx.grid(columns=rx.breakpoints(initial="1", sm="2", lg="3"), spacing="4")
```

- Custom breakpoints go on the app once, so every component shares them.
- Radix components that accept responsive values only take `rx.breakpoints`, not the list syntax. Check before mixing.
- Test at 390 and 1440. Horizontal overflow in Reflex usually comes from a fixed `width` or a long unbroken string, not from the grid.

## 6. States

Radix gives you default, hover, focus and disabled. You still owe the rest:

- **Loading**: `rx.button(..., loading=cond)` keeps the width and swaps in a spinner. For lists and cards, `rx.skeleton` shaped like the real content, not a centred `rx.spinner` over a blank page.
- **Error**: render under the field with `rx.text(..., color=rx.color("red", 11))` plus `aria_invalid` on the input; never a red border alone.
- **Selected**: `bg_color=rx.color("accent", 3)` plus `color=rx.color("accent", 11)` plus a check icon or weight change, never colour alone.
- **Empty**: a branch in the component, with one line of explanation and one action.

`rx.foreach` over a list needs all four branches around it: loading, error, empty, and data.

## 7. Components you do not rebuild

`rx.dialog`, `rx.alert_dialog`, `rx.drawer` (or `rx.sheet`), `rx.select`, `rx.tabs`, `rx.accordion`, `rx.tooltip`, `rx.popover`, `rx.table`, `rx.form`. All Radix primitives: focus trap, Escape, arrow keys and ARIA are already correct. Your job is the visual pass and the copy.

- Dialogs: short confirm only. A drawer for a side task, a page for more than three fields.
- `rx.select` is the accessible replacement for a native select: do not build a custom dropdown out of `rx.box` and `rx.text`.
- `rx.image(src=..., alt=...)` always carries alt text; `alt=""` for decorative.

## 8. Tailwind, only if the project already uses it

Tailwind is available through the plugin system, configured once in `rxconfig.py`:

```python
config = rx.Config(
    app_name="myapp",
    plugins=[rx.plugins.TailwindV4Plugin({"plugins": ["@tailwindcss/typography"]})],
)
```

Then use `class_name` instead of style props. Pick one system per codebase: mixing `padding="16px"` and `class_name="p-4"` on the same component makes the cascade unpredictable. Tokens belong in the Tailwind theme, not in both places.

## 9. Custom CSS, for the gaps

For a container width, a custom easing, or a token Radix does not expose, add one stylesheet from `assets/`:

```python
app = rx.App(stylesheets=["/style.css"])
```

Declare CSS variables there and reference them with `style={"max_width": "var(--container)"}`. One stylesheet, imported once. Do not sprinkle `<style>` blocks or per-component `style` dictionaries that duplicate the same values.

## 10. Checklist before delivery

- One `rx.theme` on the app; one accent, one grey family chosen for the brief.
- No hex in any component: `rx.color(...)` or a token constant only.
- Type and spacing read from `ui/tokens.py`, not typed inline.
- Responsive values start at the phone; checked at 390 and 1440 with no horizontal scroll.
- Loading, error, empty and selected states built for every `rx.foreach` surface.
- Radix primitives used as-is for dialogs, selects, tabs; ARIA not overridden.
- `alt` on images, `as_` matching the heading outline, focus visible on every control.
- Contrast checked on the rendered page in both appearances.
