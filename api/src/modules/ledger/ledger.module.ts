import { Module } from '@nestjs/common';
import { LedgerService } from './ledger.service';

/** Who is owed what (MONEY-1). */
@Module({ providers: [LedgerService], exports: [LedgerService] })
export class LedgerModule {}
