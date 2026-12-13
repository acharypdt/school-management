---
name: antigravity-index
description: "Index and routing map for the Antigravity Skills 2027 library (40 skills in 5 categories) as installed in this repo. Use when a task could match several skills (planning, TDD, debugging, security review, UI design, browser testing, SEO, copywriting, marketing, video, Expo/mobile), when choosing which skill to load, or when checking whether a named skill is installed here. Installed skills load by their exact ids listed below; non-installed library skills must be reported as not installed, never improvised."
---

# Antigravity Skills Index (this repo)

Source library: `Antigravity-Skills-2027.zip` (40 named skills, 78 SKILL.md
files incl. sub-skills, pulled from upstream repos 13 Dec 2026; licences stay
with the original authors — see each skill folder's LICENSE when present).
This repo installs a curated, stack-relevant subset as real OpenCode skills
under `.opencode/skills/`. The rest stay in the zip (user's Downloads folder)
and upstream repos named in the library README.

## How to route a task

1. Identify the work type. Load **exactly the installed skill(s)** that match
   (skill tool, by the ids below). More than one is fine when layers stack
   (e.g. plan → TDD → verify → review).
2. UI/UX design work always also loads `web-ui-ux` (the repo's primary
   design method) — `ui-ux-pro-max` and `frontend-design` are supporting
   references for palettes/styles/direction, they do not replace it.
3. A library skill that is **not installed**: say so plainly, name where it
   lives (zip path on this machine:
   `C:\Users\JaiHanuman\Downloads\Antigravity-Skills-2027.zip`, folder path
   inside it, upstream repo from the library index), and offer to install it.
   Never fabricate a non-installed skill's contents or claim to have loaded it.
4. After loading a skill, follow it — but repo rules still win on conflicts
   (bilingual copy freeze, token system in `apps/web/app/globals.css`,
   test gauntlet, PR flow). If a skill's assumed stack differs (Expo, Flutter,
   Reflex, Claude-specific tools), take its method and adapt explicitly;
   say what you adapted.

## Installed in this repo (load by id)

Engineering process (from obra/superpowers):
- `using-superpowers` — meta-index of the superpowers set; start here for process questions
- `writing-plans` — turn a spec into an ordered implementation plan
- `test-driven-development` — red/green/refactor for features and bugfixes
- `systematic-debugging` — reproduce, isolate, hypothesize, fix (no guessing)
- `verification-before-completion` — evidence before claiming done
- `requesting-code-review` — how to ask for and run a review pass
- `finishing-a-development-branch` — branch → PR → merge checklist

UI/design:
- `web-ui-ux` — repo's primary design method (brief → tokens → build → screenshots → rubric). Load for almost every UI task. (Installed earlier from web-ui-ux-design.zip; not part of the Antigravity zip.)
- `ui-ux-pro-max` — searchable design intelligence: styles, palettes, font pairings, UX guidelines, icons, charts, per-stack guidance (has local data + search scripts)
- `frontend-design` — distinctive visual direction when a page must not look templated

Testing:
- `webapp-testing` — Playwright-driven verification of local web apps (screenshots, console/network logs); complements the repo's Vitest + mock-server screenshot workflow

Security:
- `differential-review` — security-focused review of a diff/PR: blast radius, modified-code test coverage, reintroduced-bug checks, markdown report

Marketing/growth:
- `seo-audit` — technical + on-page + local SEO audit with fix-first plan (relevant to the public schools directory)
- `copywriting` — page/landing copy with supportable claims (directory and landing copy)

## Library skills NOT installed here (in the zip, install on demand)

Vibe Coding: GetShitDone (slash-command specs: plan/execute/audit phases —
overlap with superpowers planning), Playwright (browser automation skill),
MCPbuilder (build MCP servers), ExpoSkills (23 React Native/Expo skills —
install only if a mobile app project starts), SkillCreator (author new
skills), iOSsimulator (iOS sim automation).
Security: StaticAnalysis (CodeQL/Semgrep/SARIF), SharpEdges (dangerous APIs),
ffufWebFuzzing (hidden-endpoint fuzzing), VariantAnalysis (similar-bug
hunting), FPCheck (verify a finding is real), SupplyChainRiskAuditor
(npm/PyPI risk), InsecureDefaults (unsafe default settings).
UI Design: CanvasDesign (posters/art PNG/PDF), WebAssetGenerator
(favicons/OG images — useful later for the public site), shadcn-ui
(only if shadcn is adopted; this repo uses Tailwind tokens, not shadcn),
UIAnimation (motion presets), WebArtifactBuilder (React+Tailwind mini-apps),
FrontendSlides (HTML presentations).
Marketing: ContentStrategy, MarketingPsychology, AISEO (AI-search
visibility), PricingStrategy, ProgrammaticSEO (directory pages at scale),
ABTesting (experiment design).
Video Editing: Remotion, FFmpeg, RemotionCaptions, SlackGIFCreator,
HyperFrames, RemotionMaps, video-use, VideoEdit.

## Keeping this index true

When a skill is installed or removed, update the lists above in the same
change. Installed means the folder exists under `.opencode/skills/<id>/`
with a valid `SKILL.md` frontmatter (`name` + `description`) — check with a
directory listing, do not assume.
