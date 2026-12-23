import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SecurityAlert, SecurityEvent } from '../../entities/security-event.entity';
import { EmailModule } from '../email/email.module';
import { SecurityAlertsService } from './security-alerts.service';
import { SecurityEventsController } from './security-events.controller';
import { SecurityEventsService } from './security-events.service';

/** What was tried and refused, and the emails about it (SEC-24). Global: sign-in, roles and audio all report here. */
@Global()
@Module({
  imports: [EmailModule, TypeOrmModule.forFeature([SecurityEvent, SecurityAlert])],
  controllers: [SecurityEventsController],
  providers: [SecurityEventsService, SecurityAlertsService],
  exports: [SecurityEventsService],
})
export class SecurityModule {}
