export { RbacModule } from './rbac.module';
export { RbacService, hasPermission, propertyScopeFor, scopeMatches } from './rbac.service';
export type { PropertyScope, ResolvedAccess, RoleAssignmentGrant, ScopeType } from './rbac.service';
export { PermissionsGuard } from './permissions.guard';
export type { RequestWithAccess } from './permissions.guard';
export { RequirePermission } from './require-permission.decorator';
export { CurrentAccess } from './current-access.decorator';
