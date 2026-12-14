# Pragya Mitra — Design System v2

> Ekmatra strot: `apps/web/app/globals.css` (tokens + `pm-*` classes).
> Koi bhi naya UI banane se pehle ye doc padho. Components me hardcoded
> hex/px kabhi nahi — pehle token/class `globals.css` me banao, phir use karo.
> Naya pattern yahan document bhi karo, taaki agla agent andhere me na kaam kare.

## 1. Direction

- **Domain:** education (school admission + ERP, multi-tenant)
- **Audience:** parents phone-first, kam digital literacy + admin/staff desktop dense use
- **Mood:** premium, precise, trustworthy — vibrant par controlled
- **Mode:** operate (admin panels) + persuade (public directory/form)

Rang-biranga hai, par hierarchy ke saath: **indigo/violet primary surfaces**,
**marigold-amber ekmatra CTA accent**, teal/coral/rose/sky/pink **sirf category
colour** (KPI tiles, badges, module heading icons, avatars) ke liye. Rang kabhi
primary action se compete nahi karta, aur status kabhi rang akela nahi batata —
hamesha icon + text saath me.

Token **naam** purane navy/gold theme ke hi hain (`navy-*`, `brand-*`), values hi
badli hain. Isliye purane components bina toote naye look par chalte hain.
Naya token banate waqt naam ka matlab rakho (role ya intent), appearance nahi.

## 2. Colour tokens (`@theme` in globals.css)

| Token group | Scale | Use |
|---|---|---|
| `navy-*` (ab indigo scale) | 50 `#eef2ff` … 600 `#4338ca`, 700 `#3730a3`, 800 `#2e2766`, 900 `#211b45`, 950 `#171233` | Brand surfaces, headings, primary buttons. **Safed text sirf navy-600 aur gehre par**; navy-500/halke par safed text kabhi nahi. |
| `brand-*` (ab marigold scale) | 400 `#fbbf24`, 500 `#f59e0b`, 600 `#d97706` … | CTA accent (amber buttons, active nav pill). **Hamesha navy-950 dark text ke saath**, safed kabhi nahi. |
| `success/warning/danger/info` | 50/100/200 tints + 600/700/800 text shades | Alerts, badges, status. Text hamesha 700/800 shade halke tint (50/100/200) par — AA verified jodiyan neeche. |
| `fg` `#1f1b3d`, `fg-muted` `#504a77`, `fg-faint` `#6b6390` | — | Text ramp. `fg-faint` placeholder ke liye bhi AA pass karta hai (5.51:1 white par). |
| `surface` white, `surface-muted` `#f4f2fb` | — | Page background halka lavender; cards safed. |
| `border` `#cdc3ec` (decorative hairline), `border-input` `#8b81b8` | — | Card separation ke liye `border`; asal input boundary ke liye `border-input` (3.54:1). |
| `focus` `#4338ca`, `focus-on-dark` `#fbbf24` | — | Focus rings: halki surface par indigo, dark header/hero par marigold. |

**AA rules (PR #36 me script se measure karke fix kiye gaye):**

- `fg` on surface 16.38:1 · `fg-muted` 8.12:1 · `fg-faint` 5.51:1
- Safed on navy-600→950: 7.90:1 se 17.94:1 · navy-950 on brand-400/500: 10.74 / 8.35
- brand-400 (chhote caps labels) on navy-950: 10.74:1
- Badge pairs (700 on 200 / 600 on 50) sab 4.84:1+ — 800 shades pehle se pass the.
- Naya text/background jodi banao to pehle ratio calculate karo (4.5:1 body text,
  3:1 bade text/icons/borders). Andaaze se "AA hoga" kabhi mat likho.

Ek imaandari wali exception: decorative `border` hairline white par 1.66 hai —
ye sirf card separation hai (surface + shadow bhi hai); input ki asal boundary
`border-input` hai jo pass karti hai. Border ko 3:1 karne se har card heavy lagta.

## 3. Typography

- Sans: `--font-devanagari` + Jakarta; Display (headings): Devanagari + Fraunces serif.
  Devanagari hamesha pehle — Hindi text kabhi fallback font me nahi jana chahiye.
- Scale (tokens): `text-display` (clamp 1.75–2.25rem), `text-h1` 1.5rem,
  `text-h2` 1.125rem, `text-body` 1rem (line-height 1.65), `text-small` 0.875rem,
  `text-caption` 0.75rem (sirf labels/meta ke liye, body copy kabhi nahi).
- Panel headings `font-display text-h2 sm:text-h1` pattern follow karte hain,
  saath me module icon apne category rang me.

## 4. Spacing, radius, depth, motion

- Touch target `min-h-11` (44px) har interactive element par; inputs `min-h-12`
  aur **16px font** (`text-base`, `sm:text-sm` desktop par) taaki iOS zoom na ho.
- Radius: cards `rounded-card` (1.25rem), controls `rounded-control` (0.75rem),
  chips `rounded-full`. Ek hi model har jagah.
- Shadow: `shadow-card` (default), `shadow-lift` (hover/featured/dropdown),
  `shadow-header`. Depth zyadatar flat — har box par shadow nahi.
- Motion: `--ease-out-soft`, entry `pm-rise` (fade-up 0.45s, stagger `pm-rise-1/2`),
  sirf `transform`/`opacity` animate karo. `prefers-reduced-motion` par saari
  animation band (globals ke base rule me hai) — state change phir bhi dikhe.

## 5. `pm-*` class inventory

Classes `globals.css` ke numbered sections me hain. Yahi order doc me bhi hai.

**Surfaces & buttons (§3)**
- `.pm-card` — safed card, border + soft shadow. Har panel section isse banta hai.
- `.pm-hero` — school identity band ka gradient (indigo/violet + marigold glow).
- `.pm-glass-bar` — sticky dark header, blur ke saath (fallback solid).
- `.pm-btn-primary` — indigo-violet gradient, safed text, submit/primary action.
- `.pm-btn-amber` — marigold gradient, dark text. **Ek form par ek hi primary**
  (aur primary hamesha amber ya primary, dono nahi).
- `.pm-btn-ghost` — safed/bordered secondary (cancel, icon actions). Icon-only
  buttons par `min-h-11 px-2.5` + `aria-label` zaroor.
- `.pm-pill-amber` — active nav / selected switcher pill.
- `.pm-selected-dark` — selected filter tile (admin lists).
- `.pm-kpi-accent` + `.pm-kpi-{violet,teal,coral,pink,amber,green}` — dashboard
  tiles ki upar wali gradient strip (`--kpi-grad` variable badlo, markup nahi).
- `.pm-kpi-icon` + `.pm-kpi-icon-{indigo,violet,teal,coral,pink,amber,green}` —
  KPI icon chips (halka tint + gehra icon).
- `.pm-card-featured` / `.pm-card-quiet` — directory hierarchy: admissions-open
  cards featured (moti marigold patti + warm wash + lift), baaki quiet.
- `.pm-badge` + `.pm-badge-{indigo,violet,teal,coral,pink,amber,green,sky}` —
  status chips. Text hamesha saath me hota hai, rang akela kabhi nahi.

**Form fields (§4)**
- `.pm-input` — saare inputs/selects/textarea. Select par tokenized chevron
  pehle se laga hai (`select.pm-input`, appearance-none + SVG) — apna chevron
  dobara mat banao. Search input ke liye `pl-11` (magnifier icon ke saath).
- `.pm-label` — label **hamesha upar**, field se pehle. Placeholder label nahi hota.
- `.pm-helper` — field ke neeche halki madad (format hint).
- `.pm-field-error` — inline validation error, field ke theek neeche.
- `.pm-input[aria-invalid="true"]` — danger border, error wale field par.

**Alerts / badges / labels (§5)** — `.pm-alert-{error,success,warning,info}`:
pura-chau border + tint + gehra text. Error `role="alert"`, success `role="status"`.

**Tables (§6)** — `.pm-table` (zebra rows halke violet). Table hamesha
`<div className="overflow-x-auto">` wrapper ke andar, `min-w-[...]` ke saath —
page kabhi horizontal scroll nahi karta, table card ke andar scroll hota hai.
Numbers: `font-mono tabular-nums`, right-align jahan amounts hon.

**Empty states (§7)** — `.pm-empty` + `.pm-empty-icon`:
```tsx
<div className="pm-empty">
  <span className="pm-empty-icon" aria-hidden="true">
    <GraduationCap className="w-6 h-6" aria-hidden="true" />
  </span>
  <p className="text-small font-medium text-fg-muted">अभी कोई रिकॉर्ड नहीं है।</p>
  <p className="text-small text-fg-muted">पहला रिकॉर्ड जोड़ें — …</p>
</div>
```
Icon module ka apna lucide icon ho; neeche ek line me agla kadam (CTA text) ho.

## 6. Component states (har control ke saath ship karo)

- **Default/hover:** buttons par halki brightness lift; nav tab par halka pill.
- **Focus:** har interactive element par visible `focus-visible` ring (2px).
  Base `:focus-visible` fallback globals me hai (dark surfaces par marigold) —
  apni ring class wale controls par double ring nahi banti. `outline: none`
  bina replacement ke kabhi nahi.
- **Disabled:** `disabled:opacity-60 disabled:cursor-not-allowed` (pm-btn classes
  me pehle se). **Pending (async):** button disabled + spinner + badla hua label
  ("सेव हो रहा है...", "भेजा जा रहा है...") + `aria-busy` jahan applicable.
- **Error (input):** `.pm-input[aria-invalid]` + `.pm-field-error` neeche,
  `aria-describedby` se juda. Server/badi galtiyan banner me.
- **Selected:** `.pm-pill-amber` / `.pm-selected-dark` / badge tint + text.
- **Loading list:** spinner + "लोड हो रहा है..." line (har panel ka ek jaisa pattern).

## 7. Form patterns (system-level, har panel me ek jaisi)

1. Label upar (`pm-label` + `htmlFor`), required par `*` (danger rang, `aria-hidden`).
2. **Ek form = ek primary action.** Submit button verb + object hota hai
   ("परीक्षा बनाएं", "भुगतान दर्ज करें") — kabhi "Submit/OK" nahi.
3. Client validation submit par: galat field par `aria-invalid` + neeche
   `.pm-field-error` (kya galat hai + kya karna hai, saaf Hindi me). Type karte
   hi usi field ka error hatta hai. Reference implementation:
   `public-admission-form.tsx` (studentName/parentName/phone) + iska test.
4. Server error: `pm-alert-error` banner (`role="alert"`) upar, message plain
   Hindi me (error code prefix hata kar dikhao).
5. Success: `pm-alert-success` inline line (`role="status"`), toast nahi.
   Form reset/close ka saaf pattern panels me pehle se hai — wahi follow karo.
6. Identity fields par `autoComplete` (name/tel). Phone inputs par
   `inputMode="tel"`, amounts par `font-mono tabular-nums`.
7. Consent/DPDP jaise legal fields bina tick ke aage nahi badhte — checkbox par
   bhi `aria-invalid` + field error dikhao, sirf banner par bharosa nahi.

## 8. Lists ke teen states (kabhi skip nahi)

Har list/table/card-group ke saath: **loading** (spinner line), **empty**
(`.pm-empty`, upar §5) aur **error** (banner + retry ka rasta). Teenon ek saath
soch kar banao — sirf data wala state banana aadha kaam hai.

## 9. Navigation pattern

- Header 2-row hai: row 1 logo + language toggle, row 2 saari tabs.
- Desktop (≥1280px): 8 primary tabs row me, baaki **"और अधिक / More" dropdown**
  me (amber jab active tab menu ke andar ho). 14 tabs ek row me 1928px hote hain —
  isliye ye pattern sthayi hai; naye tab primary row me mat ghusao, More me jodo.
- Chhoti screen: saare tabs scrollable row me, active tab auto-center hota hai.
- Dropdown keyboard parity: Escape band karta hai (focus trigger par wapas),
  ArrowUp/Down/Home/End menu me ghoomte hain, `aria-haspopup/expanded/controls`.
  Naya menu banao to ye sab saath me do.

## 10. UX copy rules

- **Bilingual mandatory:** har user-facing string Hindi (Devanagari) + English —
  ya to dono bhashaon ke labels (`UI_TEXT.hi/en`, naya key additive jodo), ya
  ek hi line me "हिंदी (English)" jaisa maujooda panel pattern. Aadhi string
  kabhi nahi.
- Errors plain Hindi me: kya hua + ab kya karein, bina dosh lagaye.
- Buttons verb + object. Sentence case. Filler words nahi ("seamless", "elevate").
- **Emoji UI me kabhi nahi** — sirf lucide icons (`aria-hidden="true"` decorative par).
- UI copy me em dash nahi; colon/comma/parens use karo. (Maidaan: maujooda copy
  me "·" separator aam hai, wahi rakho.)

## 11. Accessibility gate (ship se pehle)

- Contrast: body text 4.5:1, bada text/icons/input borders 3:1 (§2 table).
- Har control Tab se reachable, visible focus ring, koi keyboard trap nahi.
- Targets ≥44px aaram se (24px minimum), inputs 16px font.
- Zoom 200% aur 320px width par usable, **koi horizontal page scroll nahi** —
  tables apne container me scroll hote hain.
- Async results `aria-live` style roles se announce hote hain (`alert`/`status`).
- `prefers-reduced-motion` ka samman (globals base rule).

## 12. Module colour map

| Module | Accent | Icon (heading) |
|---|---|---|
| Dashboard KPIs | violet/teal/coral/amber/green tiles | apne-apne |
| Students | indigo | GraduationCap |
| Attendance | teal | CalendarCheck |
| Announcements | amber | Megaphone/Pin |
| Staff | sky | Users |
| Exams | rose | ClipboardList |
| Fees | teal | IndianRupee |
| Timetable | violet | CalendarRange |
| Parents | pink | Users/HeartHandshake |

Naya module banao to is table me jodo aur category rang ek hi rakho
(heading icon, badge, tile — sab ek rang family).

## 13. UI me change kaise karein (workflow)

1. Ye doc + `globals.css` ke relevant section padho.
2. **Pehle tokens/classes** `globals.css` me (existing se kaam chale to naya mat banao).
3. Markup hardcoded Hindi+English pattern ya `UI_TEXT` additive key ke saath;
   labels for/id se jude; icons lucide hi.
4. Component tests likho/update karo (render + main flow + gate).
5. **Freeze rule:** bina explicit task ke existing text, `data-testid`, ids,
   API shapes, localStorage keys, routing mat badlo. Sirf presentation badlo;
   naya key/field additive ho to report me saaf likho.
6. Verify: typecheck + tests + lint + build green; screenshots phone (390) +
   desktop (1440) par asal me dekho, har control click karke state badlo.
7. Jo verify na ho use "not verified" likho — assume karke pass mat likho.

## 14. Known gaps (imaandari se)

- `border` decorative hairline 1.66:1 (jaanna-bujhna, §2).
- Fees panel aur kuch purane panels ke empty states abhi text-only hain;
  `.pm-empty` pattern unme dheere-dheere lagana hai (nayi screens me lazmi).
- Inline field-error pattern abhi public form par hai; baaki panels server
  banner + HTML required par hain — naye forms me inline pattern hi default hai.
- Dropdown poora browser-verify hai (1440px par): click se khulta hai,
  Escape band karke focus trigger par wapas lata hai, ArrowDown pehla item
  focus karta hai aur aage badhata hai, bahar mousedown band karta hai.
- Inline validation browser-verify hai (public form): khaali submit par
  teeno fields par `aria-invalid` + neeche error text + danger border.
- 320px par koi horizontal page overflow nahi (iframe se measure kiya);
  asal device viewport par screenshot abhi baaki hai.
- English language mode ke screenshots abhi nahi liye gaye.
