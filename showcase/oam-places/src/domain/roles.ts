export const ROLE_NAMES = {
  member: 'Membre',
  moderator: 'Modération',
  admin: 'Administration',
} as const;

export type Role = keyof typeof ROLE_NAMES;

const PERMISSIONS = {
  contribute: ['member', 'moderator', 'admin'],
  moderate: ['moderator', 'admin'],
  managePlaces: ['moderator', 'admin'],
  readStatistics: ['moderator', 'admin'],
  manageUsers: ['admin'],
  readAuditLog: ['admin'],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}
