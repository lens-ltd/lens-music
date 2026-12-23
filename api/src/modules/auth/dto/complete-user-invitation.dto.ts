import { IsNotEmpty, IsOptional, IsString, MinLength } from 'class-validator';
import { PersonName } from '../../../helpers/person-name.helper';
import { PhoneNumberField } from '../../../helpers/phone.helper';

export class CompleteUserInvitationDto {
  @PersonName()
  name: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  password: string;

  @PhoneNumberField()
  phoneNumber?: string | null;
}
