import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { LongRunning } from '../../common/interceptors/request-timeout.interceptor';
import { PERMISSIONS } from '../../constants/permission.constants';
import { currencyDigits, formatDecimal, parseDecimal } from '../../helpers/money';
import { toCsv } from '../../helpers/csv';
import { UUID } from '../../types/common.types';
import { RateLimit } from '../rate-limit/rate-limits';
import { RemoveTemporaryFile, REPORT_UPLOAD } from '../uploads/upload-limits';
import { ListReportsQueryDto, UploadReportDto } from './dto/reports.dto';
import { ReportQueryService } from './report-query.service';
import { ReportsService } from './reports.service';

/** Sales reports from partners. For staff who handle money; artists never see a whole report. */
@Controller('reports')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly query: ReportQueryService,
  ) {}

  @Get()
  @Permissions(PERMISSIONS.READ_REPORTS)
  async list(@Query() query: ListReportsQueryDto) {
    return { message: 'Reports fetched successfully', data: await this.query.list(query) };
  }

  /** Who a report can come from. */
  @Get('partners')
  @Permissions(PERMISSIONS.IMPORT_REPORTS)
  async partners() {
    return { message: 'Partners fetched successfully', data: await this.query.partners() };
  }

  @Post()
  @RateLimit('upload')
  @LongRunning()
  @UseInterceptors(RemoveTemporaryFile, FileInterceptor('file', REPORT_UPLOAD))
  @Permissions(PERMISSIONS.IMPORT_REPORTS)
  async upload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: UploadReportDto,
    @CurrentUser() user: AuthUser,
  ) {
    if (!file) throw new BadRequestException('Choose a report file');
    const { id } = await this.reports.receive(file, dto.partnerId as UUID, user.id as UUID);
    return { message: 'Report uploaded', data: await this.query.detail(id) };
  }

  @Get(':id')
  @Permissions(PERMISSIONS.READ_REPORTS)
  async detail(@Param('id', ParseUUIDPipe) id: string) {
    return { message: 'Report fetched successfully', data: await this.query.detail(id as UUID) };
  }

  @Get(':id/unmatched')
  @Permissions(PERMISSIONS.READ_REPORTS)
  async unmatched(@Param('id', ParseUUIDPipe) id: string, @Query() query: PaginationQueryDto) {
    return {
      message: 'Lines without a release fetched successfully',
      data: await this.query.unmatched(id as UUID, query),
    };
  }

  @Get(':id/unmatched.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="lines-without-a-release.csv"')
  @Permissions(PERMISSIONS.READ_REPORTS)
  async unmatchedCsv(@Param('id', ParseUUIDPipe) id: string): Promise<string> {
    const rows = await this.query.allUnmatched(id as UUID);
    return toCsv(
      ['ISRC', 'UPC', 'Title', 'Artist', 'Lines', 'Units', 'Net', 'Currency'],
      rows.map((row) => [
        row.isrc,
        row.upc,
        row.title,
        row.artist,
        row.lineCount,
        Number(row.units),
        Number(formatDecimal((parseDecimal(row.netMinor) ?? 0n) / 10n ** BigInt(currencyDigits(row.currency)))),
        row.currency,
      ]),
    );
  }

  /** Reads a failed report again, or looks again for the releases of an imported one. */
  @Post(':id/run')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.IMPORT_REPORTS)
  async run(@Param('id', ParseUUIDPipe) id: string) {
    await this.reports.run(id as UUID);
    return { message: 'Report read again', data: await this.query.detail(id as UUID) };
  }
}
