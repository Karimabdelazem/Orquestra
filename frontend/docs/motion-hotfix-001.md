# Hotfix 001 — Motion experience

Baseline: Orquestra Frontend V2. No new dependencies, API contracts, roles, routes or data changes.

- The conductor loader uses an original geometric score in the approved palette, real route/hydration loading states, and no artificial wait or progress percentage. Workspace skeleton remains. Animation starts after 220ms; tab/offscreen pausing and reduced-motion static rendering remain.
- Landing: finite staggered entrance and spring-driven hero tilt on mouse input only; no touch pointer tracking and no global event listeners.
- Workspace: brief stagger on route entry for panels and metrics; interaction feedback and existing navigation remain.
- Arabic/English retained; direction-independent loader graphic and localized accessible status. No new translation keys required.

Skill source: user archive `.claude/skills/ui-ux-pro-max/SKILL.md` and `data/motion.csv`, categories 1–5, 7–12, 15–16. Applied context-specific 150–300ms feedback, 400–600ms reveals, 800–1200ms indeterminate loading loop, pause/cleanup, and reduced-motion alternative. No skill scripts executed. CSS and existing Framer Motion only.

Manual validation after installing dependencies: run `npm test`, `npm run build`, then `npm run dev`. Check homepage with mouse and touch viewport, English/Arabic, keyboard navigation and reduced motion. Test a cold navigation under DevTools network throttling to view the actual loader (fast routes may not need it). Check workspace navigation and scan success/failure. Confirm layout and responsiveness visually; no browser performance claim is made from static review.
