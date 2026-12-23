import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { MAX_PASSWORD_LENGTH } from '../../../common/validation/fields';
import { CheckLinkDto } from './check-link.dto';

export class ConfirmPasswordResetDto extends CheckLinkDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_PASSWORD_LENGTH)
  password: string;
}
