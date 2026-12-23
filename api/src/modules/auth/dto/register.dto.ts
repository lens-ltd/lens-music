import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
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
  password: string;

  @PhoneNumberField()
  phoneNumber?: string | null;
}
