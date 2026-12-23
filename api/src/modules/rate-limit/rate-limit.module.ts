import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerStorageService } from '@nestjs/throttler';
import { RateLimitGuard } from './rate-limit.guard';

@Module({
  providers: [ThrottlerStorageService, { provide: APP_GUARD, useClass: RateLimitGuard }],
})
export class RateLimitModule {}
