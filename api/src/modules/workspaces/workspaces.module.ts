import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ReleaseWorkspaceController, WorkspacesController } from './workspaces.controller';
import { WorkspacesService } from './workspaces.service';

@Module({
  imports: [AuthModule],
  controllers: [WorkspacesController, ReleaseWorkspaceController],
  providers: [WorkspacesService],
})
export class WorkspacesModule {}
