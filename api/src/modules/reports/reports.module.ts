import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReportFile } from '../../entities/report-file.entity';
import { SalesLine } from '../../entities/sales-line.entity';
import { DeliveryModule } from '../delivery/delivery.module';
import { LedgerModule } from '../ledger/ledger.module';
import { ReportPostingService } from './report-posting.service';
import { ReportQueryService } from './report-query.service';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

/** Sales reports from partners (RPT-1, RPT-2, RPT-4). */
@Module({
  imports: [TypeOrmModule.forFeature([ReportFile, SalesLine]), DeliveryModule, LedgerModule],
  controllers: [ReportsController],
  providers: [ReportsService, ReportQueryService, ReportPostingService],
})
export class ReportsModule {}
