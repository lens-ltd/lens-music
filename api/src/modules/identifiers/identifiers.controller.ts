import { Body, Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsString, MaxLength } from 'class-validator';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { PERMISSIONS } from '../../constants/permission.constants';
import { IdentifiersService } from './identifiers.service';

class ImportUpcsDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(5000)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  upcs!: string[];
}

@Controller('identifiers')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class IdentifiersController {
  constructor(private readonly identifiersService: IdentifiersService) {}

  @Get('summary')
  @Permissions(PERMISSIONS.MANAGE_ALL_RELEASES)
  async getSummary() {
    return {
      message: 'Identifier summary fetched successfully',
      data: await this.identifiersService.getSummary(),
    };
  }

  /** Adds UPCs from the GS1 allocation to the pool. */
  @Post('upcs/import')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.MANAGE_ALL_RELEASES)
  async importUpcs(@Body() dto: ImportUpcsDto, @CurrentUser() user: AuthUser) {
    const result = await this.identifiersService.importUpcs(dto.upcs, user.id);
    return { message: `${result.added} UPC(s) added to the pool`, data: result };
  }
}
