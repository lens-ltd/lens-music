import { IsNotEmpty, IsOptional, IsString, MinLength } from 'class-validator';
import { PersonName } from '../../../helpers/person-name.helper';
import { PhoneNumberField } from '../../../helpers/phone.helper';

export class RegisterDto {
  @IsString()
  @IsNotEmpty()
  email: string;

  @PersonName()
  name: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  password: string;

  @PhoneNumberField()
  phoneNumber?: string | null;
}
