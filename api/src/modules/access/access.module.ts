import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Session } from '../../entities/session.entity';
import { EmailModule } from '../email/email.module';
import { PermissionResolver } from './permission-resolver.service';
import { RoleGrantService } from './role-grant.service';
import { FOREIGN_RECORD_INTERCEPTOR } from './foreign-record.interceptor';
import { SessionsService } from './sessions.service';
import { WorkspaceMembershipService } from './workspace-membership.service';

/** Who may do what. Global, because the guards on every controller use it. */
@Global()
@Module({
  imports: [EmailModule, TypeOrmModule.forFeature([Session])],
  providers: [
    SessionsService,
    PermissionResolver,
    RoleGrantService,
    WorkspaceMembershipService,
    FOREIGN_RECORD_INTERCEPTOR,
  ],
  exports: [SessionsService, PermissionResolver, RoleGrantService, WorkspaceMembershipService],
})
export class AccessModule {}
