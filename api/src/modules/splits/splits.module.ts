import { Module } from '@nestjs/common';
import { EmailModule } from '../email/email.module';
import { SplitsController } from './splits.controller';
import { SplitsService } from './splits.service';

/** Royalty splits (MONEY-5). */
@Module({ imports: [EmailModule], controllers: [SplitsController], providers: [SplitsService] })
export class SplitsModule {}
