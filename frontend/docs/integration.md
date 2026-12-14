# Frontend handoff

The project document defines the proposed service prefixes. This frontend intentionally does not invent final DTOs, endpoint methods or credentials. Approve contracts with each owner and keep calls through the gateway only.

| Package | Module | Gateway prefix (under /api/v1) |
|---|---|---|
| Identity | identity.tsx, auth-page.tsx | /auth, /users, /organizations |
| Event planning | planning.tsx | /events, /schedules |
| Attendance | attendance.tsx | /registrations, /checkins |
| Venue operations | venues.tsx | /venues, /crowd |
| Exhibitions | exhibitions.tsx | /exhibitors, /projects, /recommendations |
| Evaluation | evaluation.tsx | /judging, /awards |
| Communication | overview.tsx, notifications.tsx | /notifications, /analytics |

Replace demo reads/writes with feature-scoped query hooks after DTO approval. Keep data loading, error and empty states explicit. The backend must enforce identity, organization access, ownership, capacity transactions, uniqueness, check-in transitions, score validation and publication. Use safe server-managed sessions or approved token flow. Socket.IO updates should invalidate or reconcile server query state; RabbitMQ remains server-to-server. Do not implement production authentication in localStorage or expose internal service ports. Handle duplicate and delayed events on the backend. For team integration, place this directory under the monorepo's `frontend/` and coordinate shared layout/token changes with the integration lead.
