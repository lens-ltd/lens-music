import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { EmailModule } from '../email/email.module';
import { LedgerModule } from '../ledger/ledger.module';
import { ManualPayoutProvider, PAYOUT_PROVIDER } from './payout-provider';
import { PayoutsController } from './payouts.controller';
import { PayoutsService } from './payouts.service';

/** Paying owners (MONEY-7). */
@Module({
  imports: [AuthModule, EmailModule, LedgerModule],
  controllers: [PayoutsController],
  providers: [PayoutsService, { provide: PAYOUT_PROVIDER, useClass: ManualPayoutProvider }],
})
export class PayoutsModule {}
