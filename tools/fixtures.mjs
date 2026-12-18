import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
export function fixture() {
  const judgeIds = [randomUUID(), randomUUID()];
  const scope = {
    organizationId: randomUUID(),
    eventId: randomUUID(),
    published: true,
    capacity: 120,
    projects: ["EcoScan", "MedBuddy", "LearnSphere"].map((name) => ({
      id: randomUUID(),
      name,
    })),
    judgeIds,
  };
  const actors = ["Organizer", "Staff", "Visitor", "Judge"].map((role) => ({
    role,
    sub: role === "Judge" ? judgeIds[0] : randomUUID(),
  }));
  return { scope, actors };
}
export function issue(scope, role, sub = randomUUID()) {
  return jwt.sign({ ...scope, role, sub }, process.env.JWT_SECRET, {
    algorithm: "HS256",
    issuer: "orquestra-local",
    audience: "orquestra-ops",
    expiresIn: "3h",
  });
}
