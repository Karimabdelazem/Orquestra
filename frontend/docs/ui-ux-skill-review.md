# UI/UX Pro Max — applied review

Source: user-provided `ui-ux-pro-max-skill-main(1).zip`, `.claude/skills/ui-ux-pro-max/SKILL.md`, `data/motion.csv`, `data/ux-guidelines.csv`, `data/stacks/nextjs.csv`; also inspected `.claude/skills/design-system/SKILL.md`. The archive was read as reference, not executed or installed.

- UX animation guidance: use loading feedback for async operations, avoid continuous decorative loops, support reduced motion, preserve layout and focus. V2 uses Next App Router loading boundaries and a skeleton for persisted workspace hydration; no artificial splash delay. Loader loops pause when offscreen or document hidden; observer and listener are cleaned up on unmount.
- Motion guidance: context-specific timing, transform/opacity for entrances, reduced-motion alternatives. V2 uses brief hover/press feedback, staggered hero reveal, one-time feature reveals, short route entrances, scan feedback and user-driven product preview. Existing Framer Motion dependency is reused; no GSAP installation.
- RTL guidance: use directional layout review for controls, icons, charts and visual patterns. V2 sets document lang/dir, mirrors sidebar and reading order, preserves codes/times and canonical enum values. Arabic uses local system font fallbacks. Chart axes remain LTR with translated labels. This is client-side language preference; no locale-specific SEO routes yet.
- Accessibility and interaction: visible focus, labelled controls, mobile layout, explicit text on status, no hover-only essential functionality. Existing brand palette is retained; loader and controls use semantic tokens. A real keyboard, mobile and screen-reader audit is still required.
- Translation scope: interface copy, major demo messages and sample labels; project names, identifiers and user-entered content should not be automatically translated. Backend-provided messages need agreed error keys later.

Validation: local pure model and localization tests; syntax transpilation. Dependency-aware compile and browser rendering require an npm install that succeeds. Do not infer visual verification from code inspection.
