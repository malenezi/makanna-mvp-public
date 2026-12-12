import matrixJson from '@makanna/contracts/permissions/matrix.json';
import { ROLES, type Role } from '../../../common/auth/request-context';

interface MatrixFile {
  roles: Record<string, string>;
  permissions: Record<string, { description: string; roles: string[]; anyAuthenticated?: boolean }>;
}

const matrix = matrixJson as MatrixFile;

export type PermissionKey = string;

/** Fails at start-up if the matrix names a role the code does not know, or the reverse. */
export function assertMatrixConsistent(m: MatrixFile = matrix): void {
  const declared = Object.keys(m.roles).sort();
  if (JSON.stringify(declared) !== JSON.stringify([...ROLES].sort())) {
    throw new Error(`permission matrix roles ${declared.join(',')} differ from code roles`);
  }
  for (const [key, p] of Object.entries(m.permissions)) {
    for (const r of p.roles) {
      if (!(ROLES as readonly string[]).includes(r)) throw new Error(`${key}: unknown role ${r}`);
    }
  }
}

export function permissionExists(key: PermissionKey): boolean {
  return Object.prototype.hasOwnProperty.call(matrix.permissions, key);
}

export function rolesFor(key: PermissionKey): Role[] {
  const p = matrix.permissions[key];
  if (!p) throw new Error(`unknown permission ${key}`);
  return p.roles as Role[];
}

/** True for operations any verified user may call, even before a role is granted (invitation acceptance). */
export function isAnyAuthenticated(key: PermissionKey): boolean {
  return matrix.permissions[key]?.anyAuthenticated === true;
}

export function isAllowed(key: PermissionKey, roles: readonly Role[]): boolean {
  if (isAnyAuthenticated(key)) return true;
  return rolesFor(key).some((r) => roles.includes(r));
}

export function allPermissions(): PermissionKey[] {
  return Object.keys(matrix.permissions);
}
