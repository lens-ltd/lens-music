import { Module } from '@nestjs/common';
import { EarningsController } from './earnings.controller';
import { EarningsService } from './earnings.service';
import { LedgerService } from './ledger.service';

/** Who is owed what (MONEY-1). */
@Module({
  controllers: [EarningsController],
  providers: [LedgerService, EarningsService],
  exports: [LedgerService],
})
export class LedgerModule {}
