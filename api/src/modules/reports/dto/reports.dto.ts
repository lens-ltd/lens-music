import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import { ReportFileStatus } from '../../../entities/report-file.entity';

export class ListReportsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(ReportFileStatus)
  status?: ReportFileStatus;
}

export class UploadReportDto {
  /** Who sent it. */
  @IsUUID()
  partnerId!: string;
}
