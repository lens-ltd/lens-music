import { IsEmail, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { PersonName } from '../../../helpers/person-name.helper';
import { PhoneNumberField } from '../../../helpers/phone.helper';

export class RequestUserInvitationDto {
  @PersonName()
  name!: string;

  @IsEmail()
  email!: string;

  @PhoneNumberField()
  phoneNumber?: string | null;
}
