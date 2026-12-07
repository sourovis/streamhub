export const roleNames = ["super_admin", "admin", "moderator", "editor"] as const;
export type StaffRole = (typeof roleNames)[number];

export const permissionKeys = [
  "dashboard.view",
  "catalog.view",
  "catalog.create",
  "catalog.update",
  "catalog.submit",
  "content.approve",
  "content.publish",
  "content.archive",
  "episodes.manage",
  "media.manage",
  "taxonomy.manage",
  "users.view",
  "users.suspend",
  "reports.view",
  "reports.resolve",
  "community.moderate",
  "banners.manage",
  "analytics.view",
  "staff.manage",
  "roles.manage",
  "settings.manage",
  "security.manage",
  "audit.view",
] as const;

export type PermissionKey = (typeof permissionKeys)[number];

export const rolePermissions: Record<StaffRole, PermissionKey[]> = {
  super_admin: [...permissionKeys],
  admin: [
    "dashboard.view",
    "catalog.view",
    "catalog.create",
    "catalog.update",
    "catalog.submit",
    "content.approve",
    "content.publish",
    "content.archive",
    "episodes.manage",
    "media.manage",
    "taxonomy.manage",
    "users.view",
    "users.suspend",
    "reports.view",
    "reports.resolve",
    "community.moderate",
    "banners.manage",
    "analytics.view",
    "settings.manage",
    "audit.view",
  ],
  moderator: [
    "dashboard.view",
    "reports.view",
    "reports.resolve",
    "community.moderate",
  ],
  editor: [
    "dashboard.view",
    "catalog.view",
    "catalog.create",
    "catalog.update",
    "catalog.submit",
    "episodes.manage",
    "taxonomy.manage",
    "analytics.view",
  ],
};

export function isStaffRole(value: string): value is StaffRole {
  return roleNames.includes(value as StaffRole);
}
