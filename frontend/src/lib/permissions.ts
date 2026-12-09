import type { Employee, Role } from "@/types";

export function isAdmin(user: Employee | null | undefined): boolean {
  return user?.role === "Admin";
}

export function isSalesManager(user: Employee | null | undefined): boolean {
  return user?.role === "Sales Manager";
}

export function isCollectionManager(user: Employee | null | undefined): boolean {
  return user?.role === "Collection Manager";
}

export function canAccessPath(role: Role | undefined, pathname: string): boolean {
  if (!role) return false;
  if (role === "Admin") return true;

  if (pathname === "/dashboard" || pathname.startsWith("/dashboard/")) return true;
  if (pathname === "/calendar" || pathname.startsWith("/calendar/")) return true;
  if (pathname === "/profile" || pathname.startsWith("/profile/")) return true;

  if (role === "Sales Manager") {
    if (pathname === "/customers" || pathname.startsWith("/customers/")) return true;
    if (pathname === "/orders" || pathname.startsWith("/orders/")) return true;
    return false;
  }

  if (role === "Collection Manager") {
    if (pathname === "/payments" || pathname.startsWith("/payments/")) return true;
    return false;
  }

  return false;
}

export function canEditRecord(
  user: Employee | null | undefined,
  record: { employeeId: string } | null | undefined,
): boolean {
  if (!user || !record) return false;
  if (isAdmin(user)) return true;
  if (isSalesManager(user)) return record.employeeId === user.id;
  return false;
}

export function canDeleteRecord(
  user: Employee | null | undefined,
  record: { employeeId: string } | null | undefined,
): boolean {
  return canEditRecord(user, record);
}

export function canAssignRecord(user: Employee | null | undefined): boolean {
  return isAdmin(user);
}

export function canManageEmployees(user: Employee | null | undefined): boolean {
  return isAdmin(user);
}
