import { Module } from '@nestjs/common';
import { EmailService } from './email.service';
import { SecurityNoticesService } from './security-notices.service';

@Module({
  providers: [EmailService, SecurityNoticesService],
  exports: [EmailService, SecurityNoticesService],
})
export class EmailModule {}
