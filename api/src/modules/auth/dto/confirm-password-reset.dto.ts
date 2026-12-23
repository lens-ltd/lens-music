import { IsNotEmpty, IsString } from 'class-validator';
import { CheckLinkDto } from './check-link.dto';

export class ConfirmPasswordResetDto extends CheckLinkDto {
  @IsString()
  @IsNotEmpty()
  password: string;
}
