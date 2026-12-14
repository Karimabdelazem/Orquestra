# Orquestra — Everything in Sync.

An editable Next.js frontend MVP for event operations. One app, six preview roles, and screens for all seven work packages. This is a local, interactive prototype, not a production service. All sample names, events, attendance and scores are fictional. Do not enter real credentials, personal data or real tickets.

## Start

Requirements: Node.js 22.13+ (LTS recommended), npm, internet for initial dependency installation.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Click **Explore the workspace**. Select a role and an event from the workspace header. Changes persist in this browser only. Reset them under My profile. No API, database, payment, or account is needed.

```bash
npm run test
npm run typecheck
npm run build
npm start
```

First install creates the package lock; commit it to the repository after checking the resolved versions. There is no verified lockfile in this delivery because npm could not reach its registry in the build environment. Do not commit node_modules, .next or local .env files.

## Demo walkthrough

1. Organizer: open Events, create/publish a new event or select Deep Minds; add halls and a schedule. Schedule overlaps are rejected.
2. Visitor: select Tech Horizons and reserve a pass; Deep Minds already has a sample pass. A QR encodes the demo pass ID.
3. Staff: select Deep Minds, open Check-in desk, select DEMO-010 and validate Event entry. Enter a hall using Zone entry; exit using Zone exit or Event exit. Repeated or invalid scans are rejected. Camera scanning is not implemented; use pass-code input (or a keyboard-wedge scanner).
4. Organizer: view Venue operations and Analytics; both update from the same local state. No RabbitMQ or Socket.IO is connected yet.
5. Exhibitor: submit a fictional project, then switch to Organizer and approve it. Visitor can filter projects by interests.
6. Judge: evaluate an assigned project. Organizer can inspect rankings and publish results. Tie scores share rank in this MVP.
7. Read Notifications; use Profile to reset the demo.

## Project layout

- `app/`: public pages and App Router workspace routes.
- `components/`: shared shell, navigation and accessible UI primitives.
- `features/`: separate modules for the seven packages.
- `lib/model.ts`: shared demo types and pure business rules.
- `lib/seed.ts`: synthetic data only.
- `lib/store.tsx`: replaceable local demo state; not a backend or authorization layer.
- `app/globals.css`: shared brand tokens, responsive layout and motion.
- `tests/`: pure model tests using Node's test runner.
- `docs/`: approved project document and integration/design guidance.

## Integration status

Frontend-only. Route and role controls are for visual preview, not security boundaries. The approved gateway is `/api/v1` on port 4000. DTOs and final endpoint methods must be agreed with owners before replacing local state with TanStack Query/Axios and Socket.IO. No real login, server-side RBAC, transactions, QR verification, file upload, email delivery, persistence across devices, or live network events. Venue map is a schematic, not a real venue editor; booths are reference labels. Admin and organizer currently share management views. Public event content is demo content. This implementation uses local reusable UI components styled with Tailwind tokens/CSS, not a generated shadcn/ui installation. Recharts, Framer Motion, Lucide, QRCodeSVG and Plus Jakarta Sans are declared dependencies. Axios and TanStack Query are intentionally deferred until gateway contracts are approved.

## Verification

Four pure-model tests passed in Node 22.16. TypeScript/TSX files were syntax-transpiled using the available compiler. npm install failed with DNS EAI_AGAIN, so actual Next.js build, full dependency-aware typecheck and browser interaction/visual verification remain unverified. Run the commands above before integrating or deploying. This is not a production-ready release.

## V0.2 — Motion and Arabic / English

Switch languages using EN / عربي in public navigation, demo authentication and workspace header. Language is remembered in this browser and the workspace uses RTL in Arabic. Canonical role/status/category values remain English for integration. User-entered content and technical codes are preserved. The landing page includes a four-stage interactive product tour; all example metrics are illustrative. Loading indicators are tied to actual loading boundaries or workspace state restoration, with no enforced delay. Existing demo state and routes remain compatible. The skills review is in `docs/ui-ux-skill-review.md`.

V0.2 verification: run `npm test`, `npm run typecheck`, `npm run build` and manually switch languages in all roles, open routes at mobile widths, and test reduced motion. Dependency installation and browser testing are not verified in the delivery environment. Do not deploy before these checks.
