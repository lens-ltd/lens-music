import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReportFile } from '../../entities/report-file.entity';
import { SalesLine } from '../../entities/sales-line.entity';
import { DeliveryModule } from '../delivery/delivery.module';
import { ReportQueryService } from './report-query.service';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

/** Sales reports from partners (RPT-1, RPT-2, RPT-4). */
@Module({
  imports: [TypeOrmModule.forFeature([ReportFile, SalesLine]), DeliveryModule],
  controllers: [ReportsController],
  providers: [ReportsService, ReportQueryService],
})
export class ReportsModule {}
