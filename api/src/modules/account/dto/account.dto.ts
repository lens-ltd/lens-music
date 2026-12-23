import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { StopMfaDto } from '../../auth/dto/mfa.dto';

/** Deleting an account takes the password and a code. */
export class RequestDeletionDto extends StopMfaDto {}

export class ExportAccountDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  currentPassword!: string;

  /** Needed from someone who uses two-step sign-in. */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  code?: string;
}
