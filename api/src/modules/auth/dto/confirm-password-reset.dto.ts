import { IsNotEmpty, IsString, MinLength } from 'class-validator';
import { CheckLinkDto } from './check-link.dto';

export class ConfirmPasswordResetDto extends CheckLinkDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  password: string;
}
