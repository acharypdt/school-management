# Components and states

Read this while building any interactive element, form, table, navigation or overlay.

## 1. The eight states

Every interactive element owes the states that apply to it.

| State | What changes | Common failure |
|---|---|---|
| default | resting appearance | nothing to fail |
| hover | background, border or elevation steps | hover-only affordance on touch |
| focus-visible | ring at 2px, offset 2px, from tokens | ring removed, or only on click |
| active | pressed: 1px translate or darker fill | no tactile feedback at all |
| disabled | reduced contrast, `cursor: not-allowed`, `aria-disabled` | disabled button that still fires, or one that hides why it is disabled |
| loading | spinner in place, width locked, `aria-busy` | layout jump when the label changes |
| error | message under the control, `aria-invalid`, icon plus text | red border only |
| selected | fill plus a check or marker, `aria-selected` | colour alone |

Rule: measure the states, do not assume them. A button that passes at rest can fail on hover, and a select that passes at rest often fails when open.

## 2. Buttons

- **Variants**: primary (one per view), secondary (outline or tonal), ghost (toolbar and table rows), destructive (danger token, and a confirm that names the object).
- Sizes: 32px compact (tables), 40px default, 48px touch-primary. Padding on an 8px rhythm, min-width so a label change does not resize it.
- Label is verb + object. No icon-only button without an `aria-label` and a tooltip.
- Loading: keep the width, replace the label with a spinner and keep an accessible name.
- Never two primary buttons in one region. Never a blue Delete.

## 3. Forms

Anatomy, top to bottom: label (always visible) - control - helper text (when the format is not obvious) - error (replaces helper text, does not stack with it).

- Placeholder is never the label. It disappears exactly when it is needed.
- Validate on blur and on submit, not on every keystroke. Never clear a field on error.
- Error text: what is wrong and how to fix it, under the field, with `aria-describedby` and `aria-invalid`. Summary at the top only in addition, never instead.
- One primary action. Cancel is a ghost or link, and it is left of the primary or below it, consistently.
- Group related fields with a fieldset and a legend. Two columns maximum; single column for anything long or mobile-first.
- `autocomplete` on name, email, tel, street-address, current-password, new-password, one-time-code.
- File inputs and selects get custom triggers with full keyboard parity. A native `<select>` left to draw its own chevron against the edge is a defect: use a button trigger that announces the current value, a chevron placed with inner padding from tokens, and typeahead, arrows, Home/End, Escape, and `aria-expanded` that toggles something visible.
- Long forms: show progress, save drafts, do not lose input on validation failure.

## 4. Tables

- Sticky header, row hover, 40-48px row height for app density, zebra only when rows are dense and wide.
- Numbers right-aligned with tabular figures; text left; actions in a trailing column, revealed on hover but always reachable by keyboard.
- Sortable columns marked with an arrow in the header and `aria-sort`.
- Selection: checkbox column, header checkbox for all, count and bulk actions in a bar that appears when selection is non-empty.
- Pagination or virtual scroll above roughly 100 rows. Say which, and keep the page size stable.
- Empty state inside the table body: one line explaining what would appear here, one action to create it.

## 5. Navigation

- Five primary destinations or fewer. More than that means a grouping problem, not a bigger nav.
- Current location visible in every state: colour plus weight or a marker, `aria-current="page"`.
- Sidebar collapses to an icon rail between 768 and 1024, to a drawer below 768.
- Back always works and preserves scroll. Deep links survive refresh and share.
- Mobile: bottom bar for up to five peer destinations, hamburger for the rest - not both for the same items.

## 6. Overlays

| Need | Use |
|---|---|
| short confirm, one or two fields | dialog, max 480px |
| side task while keeping context | drawer, 400-560px |
| more than three fields, or a sub-flow | page or route |
| destructive confirm | dialog naming the object, danger action on the right |
| long reference content | popover or inline expansion, not a modal |

Every overlay: focus moves in and is trapped, Escape closes, focus returns to the trigger, background scroll locked, `aria-modal` and a labelled title.

## 7. The three states you always owe

For every list, table, card group, chart and page:

- **Empty**: what this space is for, why it is empty, one action. Never a shrug and never a bare illustration with no words.
- **Loading**: skeletons that match the real layout, not a centred spinner over a blank page. Under 300ms, show nothing.
- **Error**: what failed, whether data was saved, one retry action, and a way out.

## 8. Feedback and status

- Toasts: one line, dismissible, auto-dismiss after 5s except errors, never the only channel for something important.
- Inline confirmation beats a toast for anything the person must act on.
- Progress: determinate when you know the amount, indeterminate only for short unknown waits.
- Badges and counts: number plus accessible label ("3 unread"), never a bare dot as the only signal.

## 9. Component quality checklist

- All applicable states built and looked at.
- Keyboard path complete, focus visible throughout.
- Contrast measured, not estimated.
- Copy real, not placeholder.
- Works at 320px and at 1440px.
- No raw hex, px or timing inside the component.
- One component, one job: a "card" that is sometimes a button, sometimes a link and sometimes a form is three components.
