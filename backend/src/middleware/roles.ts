import { requireRole as authorizationRequireRole } from "./authorization";

export const requireRole = authorizationRequireRole;
export const requireAdmin = requireRole("Admin");
