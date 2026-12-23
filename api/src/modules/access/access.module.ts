import { Global, Module } from '@nestjs/common';
import { PermissionResolver } from './permission-resolver.service';
import { RoleGrantService } from './role-grant.service';
import { FOREIGN_RECORD_INTERCEPTOR } from './foreign-record.interceptor';
import { WorkspaceMembershipService } from './workspace-membership.service';

/** Who may do what. Global, because the guards on every controller use it. */
@Global()
@Module({
  providers: [
    PermissionResolver,
    RoleGrantService,
    WorkspaceMembershipService,
    FOREIGN_RECORD_INTERCEPTOR,
  ],
  exports: [PermissionResolver, RoleGrantService, WorkspaceMembershipService],
})
export class AccessModule {}
