import { Global, Module } from '@nestjs/common';
import { PermissionResolver } from './permission-resolver.service';
import { RoleGrantService } from './role-grant.service';

/** Who may do what. Global, because the guards on every controller use it. */
@Global()
@Module({
  providers: [PermissionResolver, RoleGrantService],
  exports: [PermissionResolver, RoleGrantService],
})
export class AccessModule {}
