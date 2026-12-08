import type { Account } from '../types'

export function getAuthenticatedPath(user: Account): string {
  if (user.platformRole === 'super_admin' || user.platform_role === 'super_admin') {
    return '/super-admin/dashboard'
  }

  if (
    user.role === 'team' ||
    user.role === 'salesperson' ||
    user.roleId === 'ROLE-SALESPERSON'
  ) {
    const perms = Array.isArray((user as any).permissions) ? ((user as any).permissions as string[]) : []
    if (perms.includes('process_pos_sale')) return '/pos'
    if (perms.includes('view_inventory')) return '/inventory'
    if (perms.includes('view_batches') || perms.includes('manage_batches')) return '/batches'
    if (perms.includes('view_prescriptions') || perms.includes('manage_prescriptions')) return '/prescriptions'
    return '/pos'
  }

  return '/overview'
}

export function isSuperAdmin(user: Account | null | undefined): boolean {
  return user?.platformRole === 'super_admin' || user?.platform_role === 'super_admin'
}
