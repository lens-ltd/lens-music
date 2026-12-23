import { Transform } from 'class-transformer';
import { IsEmail, IsEnum, IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';
import { PAYOUT_CURRENCIES, WorkspaceRole, WorkspaceType } from '../../../constants/workspace.constants';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateWorkspaceDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @IsEnum(WorkspaceType)
  type!: WorkspaceType;
}

export class UpdateWorkspaceDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @IsEnum(WorkspaceType)
  type?: WorkspaceType;

  /** Null clears it. */
  @ValidateIf((dto: UpdateWorkspaceDto) => dto.defaultLabelId !== undefined && dto.defaultLabelId !== null)
  @IsUUID()
  defaultLabelId?: string | null;

  @IsOptional()
  @IsIn(PAYOUT_CURRENCIES)
  payoutCurrency?: string;
}

export class AddWorkspaceMemberDto {
  @Transform(trim)
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsEnum(WorkspaceRole)
  role!: WorkspaceRole;
}

export class UpdateWorkspaceMemberDto {
  @IsEnum(WorkspaceRole)
  role!: WorkspaceRole;
}

export class MoveReleaseDto {
  @IsUUID()
  workspaceId!: string;
}
