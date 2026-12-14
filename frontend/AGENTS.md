# Orquestra frontend working agreement

Read `docs/Orquestra_Project_Documentation.docx` and `docs/design-system.md` before coding. Preserve the approved 14-service architecture. Scope your changes to the assigned package; inspect the current branch, dependencies and contracts first. Use strict TypeScript, SOLID at genuine boundaries, KISS, DRY and YAGNI. Avoid speculative generic abstractions, new dependencies and cross-package changes without agreement. Use one frontend, shared UI primitives and semantic tokens. Do not use local demo authorization or capacity checks as production security; all real permissions, validation and atomic writes belong to the backend. Never store real tokens or tickets in the demo state. Prefer small PRs, validate accessibility and responsive behavior, respect reduced motion, and test affected flows. Report exactly which checks actually ran; do not claim build or browser tests passed if they did not. See integration mapping in docs. 

## Bilingual UI and motion
Use `useLocale()` and the translation dictionary for UI copy, labels and messages. Keep enum values, IDs, routes, payloads, API contracts and user-entered data unchanged. Set explicit canonical values on all localized options. Arabic mirrors navigation and content using logical CSS properties; keep QR codes and technical identifiers legible. Use CSS for short feedback and Framer Motion for meaningful reveals. No forced loading timers or endless decorative animations. Use actual Next.js loading boundaries, aria-busy, static reduced-motion states, and pause loaders outside the viewport/hidden tab. Consult `docs/ui-ux-skill-review.md` before new UI work.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
