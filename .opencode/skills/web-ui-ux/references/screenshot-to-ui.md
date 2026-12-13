# Screenshot to interface

Read this when the user gives a screenshot, mockup, Figma export or a photo of a design and wants the interface built to match it, or when they ask to change one element of an existing screen.

## 1. Fidelity is the brief

When a reference image is given, the reference wins over taste. Your job is not to improve the design, it is to reproduce it. If you think the reference is wrong, build it faithfully first and say what you would change afterwards. Silently redirecting a clear reference toward your own preferences is failure.

State this in one line before you start: "Building to match the reference; not restyling."

## 2. Read the image before you write anything

Do not start coding from a glance. Inventory it:

1. **Zones** - how many horizontal bands, in what order, which one dominates.
2. **Grid** - column count, gutter, container width, where content starts and stops on both edges.
3. **Type** - how many sizes, which one is display, the weight contrast, whether the measure is narrow or full width.
4. **Colour** - sample the actual pixels: background, surface, text, muted text, border, one accent. Note the exact values, do not eyeball a "close" hex.
5. **Spacing** - estimate the rhythm in 4 or 8px steps by measuring one known element (a button height, a line of body text) and scaling from it.
6. **Assets** - which visuals are photographs, which are illustrations, which are icons, which are pure CSS (gradients, borders, shapes).
7. **States visible** - active nav item, filled input, selected tab, a badge. These tell you what the component set has to include.

Write this inventory down as a short list. It becomes your build order and your later diff.

## 3. Build in the fidelity ladder

Each rung is verifiable before the next one starts.

1. **Structure**: the zones and the grid, with correct proportions and nothing else. Check the silhouette matches.
2. **Type**: the sizes, weights, line-heights and measure, with the real copy.
3. **Colour**: sampled values into the token layer.
4. **Spacing**: the rhythm, padding and gaps.
5. **Assets**: images, icons, decorative detail.
6. **States and interaction**: what the screenshot implies but does not show.

Do not jump to 5 or 6 while the silhouette is wrong. Polishing assets on a broken grid is the most common way a reproduction fails.

## 4. Text and assets

- **Use the exact text** in the reference, character for character, including casing and punctuation. Never substitute lorem ipsum. If text is unreadable, use the closest plausible string and mark it in the delivery note.
- **Never embed the screenshot itself** as the page or as a background. The output is code, not a picture of code.
- **Photographs**: crop or extract them from the reference where they are clean. If a photo is occluded or is the page background, generate or source a replacement rather than leaving a grey box.
- **Low-resolution assets**: upscale the asset itself. Do not stretch it with CSS; a blurry hero is a fidelity failure that no amount of correct layout hides.
- **Icons**: redraw as inline SVG in `currentColor` from a consistent set. Never emoji, never a font icon that renders differently across machines unless the project already uses one.
- **Decorative shapes**: gradients, blurs, noise, and angled sections are CSS, not images.
- **Mobile screenshots**: drop the device frame and the browser chrome. Reproduce the UI inside the frame, not the phone around it.

## 5. Several screenshots at once

Decide the relationship before building:

- Different pages of one site: build them as separate routes and link them with real navigation.
- Different tabs or views of one app: build one shell and switch views inside it.
- Unrelated designs: build them as separate pages, each labelled, so they can be compared.
- Desktop plus mobile of the same screen: one responsive implementation, not two pages.

## 6. Changing one element

When the user points at an element in the rendered page (a selected element, an outerHTML snippet, a screenshot with an arrow):

- Treat the selection as a **locator**, not as source code. The live DOM differs from the source: JSX uses `className`, templates use directives, libraries inject attributes at runtime.
- Find the code that produces that element (match tag, classes, ids and text), then change only that element and the logic that renders it.
- Leave everything else byte-identical. Do not reformat, reorder or "tidy" neighbouring code.
- **Edit, do not regenerate.** For an existing file, make exact string replacements. Re-emitting the whole file loses work and introduces diffs nobody asked for.

## 7. Verify by looking

Screenshot your build at the same aspect ratio as the reference, at desktop and mobile widths, then compare side by side:

- Silhouette and zone proportions match.
- Type sizes and weights match.
- Sampled colours match (check the hex, not the impression).
- Spacing rhythm matches; nothing is compressed or floating.
- No asset is stretched, missing or a placeholder.

Fix what one comparison shows, then look once more. Two passes is the limit; report what remains instead of looping.

## 8. Delivery note

- What was reproduced, and which reference (file name or screenshot).
- What could not be read or extracted, and what you used instead.
- What was built beyond the reference: states, responsive behaviour, interaction that the image implied.
- What is still visually different, named honestly rather than smoothed over.
