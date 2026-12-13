# Next.js stack notes

Read this when the project is Next.js (App Router) or when the output has to become Next.js code. The method in SKILL.md is unchanged; this file only says where the design decisions land in a Next.js codebase.

## 1. Server or client, decided by the design

The design decides this, not the other way round.

| The element | Where it belongs |
|---|---|
| layout, static sections, headings, cards, tables at rest | Server Component (default, no directive) |
| anything with hover/active state that needs JS | Client Component, or pure CSS `:hover` in a Server Component |
| dropdown, tabs, dialog, combobox, toast | Client, via a headless library (Radix, Base UI) |
| form with validation and optimistic feedback | Client form + Server Action |
| chart | Client (canvas needs the DOM), data fetched on the server and passed down |
| theme toggle | Client, with the class set before paint (see 6) |

Rules:

- Push `"use client"` down to the leaf, never to the page. One interactive button does not make the page a client page.
- A design that needs `useState` for a purely visual effect is usually a design that should be CSS. Check before reaching for state.
- Never fetch data in a Client Component when a Server Component parent can fetch it and pass it down.

## 2. File-level states are design states

The three states every surface owes map onto App Router files. Build them, do not leave them to the default:

```
app/invoices/
  page.tsx          the surface
  loading.tsx       skeleton matching the real layout, not a spinner
  error.tsx         "use client"; what failed, one retry, a way out
  not-found.tsx     for a missing record
```

- `loading.tsx` must mirror the final layout's block sizes, or the page jumps when data lands.
- `error.tsx` needs a reset action and a plain-language message. No stack traces in production.
- Empty state is not a file: it is a branch inside the page, with copy and one action.

## 3. Fonts and images

- `next/font/local` or `next/font/google`, loaded once in the root layout, exposed as a CSS variable (`variable: "--font-sans"`) and referenced by the token layer. No `<link>` to Google Fonts, no layout shift.
- `next/image` for every content image: explicit `width`/`height` or `fill` with a sized parent. Design the image slot with a fixed aspect ratio so nothing reflows (CLS under 0.1).
- `priority` on the hero image only. Everything below the fold lazy-loads by default.
- Decorative images get `alt=""`; content images get a real description.

## 4. Tokens with Tailwind v4

One source of truth. Define tokens once in CSS, expose them to utilities through `@theme`, and never write raw hex in a component.

```css
/* app/globals.css */
@import "tailwindcss";

@theme {
  --color-surface: #fbfaf8;
  --color-surface-raised: #ffffff;
  --color-ink: #14120f;
  --color-ink-muted: #6b655c;
  --color-line: #e4e0d9;
  --color-accent: #2f5d50;
  --color-danger: #a3372c;

  --font-sans: var(--font-inter), system-ui, sans-serif;
  --radius-card: 14px;
  --shadow-card: 0 1px 2px rgb(20 18 15 / 0.06);
  --ease-out: cubic-bezier(0.2, 0, 0, 1);
}
```

That gives `bg-surface`, `text-ink-muted`, `border-line`, `rounded-card` automatically. If a component needs `bg-[#fbfaf8]`, a token is missing.

With Tailwind v3, the same list goes in `tailwind.config.ts` under `theme.extend` referencing CSS variables. Do not run both systems.

## 5. Components

- Use one primitive layer (shadcn/ui, Radix, Base UI, or the project's own) and style it from tokens. Never mix two component libraries.
- shadcn components arrive with `:focus-visible` rings, disabled states and ARIA already wired; change their colours through tokens, do not strip their behaviour.
- Re-skin by editing the component's variants, not by wrapping it in classes at every call site. Call sites should read `variant="destructive"`, not a pile of utility classes.
- `class-variance-authority` variants for button/badge/banner keep the eight states in one place.

## 6. Dark mode without a flash

Set the class on `<html>` before first paint, from a cookie or an inline script in the root layout, and let CSS variables do the rest. `next-themes` handles this; if writing it by hand, the inline script runs before hydration and reads `localStorage` plus `prefers-color-scheme`.

Never render a theme toggle that resolves after hydration: the page flashes the wrong theme, which is a design defect, not a minor bug.

## 7. Forms

- Server Action for the submit, `useActionState` (or the project's equivalent) for pending and error state.
- Validate on the server; mirror the same rules on the client only for fast feedback.
- The pending state is a design state: keep the button's width, swap the label for a spinner, set `aria-busy`, disable only the submit.
- Field errors come back keyed by field name and render under the field, with `aria-describedby` and `aria-invalid`.
- Never lose typed input on a failed submit: return the values and repopulate.

## 8. Motion

- CSS transitions for state and hover; `framer-motion` (or `motion`) only for layout animation, presence and gestures.
- Any component using `framer-motion` is a Client Component. Keep that boundary at the smallest element that actually animates.
- Respect reduced motion with `useReducedMotion()` from the library or a media query; never animate on mount for decoration.
- Scroll-driven effects: prefer CSS `animation-timeline` where support allows, and always render the final state without JS.

## 9. Accessibility in a server-rendered page

- Landmarks and heading order live in the layout and page files; one `h1` per route.
- Route changes must move focus and announce the new page. `next/link` does not do this for you: on navigation, focus the `main` heading or use a live region.
- A skip link is the first focusable element in the root layout.
- Client-only widgets (combobox, dialog, menu) keep their ARIA from the headless library. Do not hand-roll `role` attributes on top of it.
- Test with keyboard only and with the reduced-motion flag on.

## 10. Checklist before delivery

- `"use client"` only on leaves that need it.
- `loading.tsx`, `error.tsx` and an empty branch exist for every data surface.
- Fonts through `next/font`; images through `next/image` with fixed aspect ratios.
- Every colour, radius, shadow and duration comes from a token; no raw hex, no arbitrary values.
- One component library, re-skinned through variants.
- Theme resolved before paint, no flash.
- Keyboard path and focus ring checked on a real render at 390, 768 and 1440.
- `npm run build` clean: no hydration mismatch warnings, no unused client boundaries.
