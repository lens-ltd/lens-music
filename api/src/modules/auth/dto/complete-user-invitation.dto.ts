import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { PersonName } from '../../../helpers/person-name.helper';
import { PhoneNumberField } from '../../../helpers/phone.helper';
import { CheckLinkDto } from './check-link.dto';

export class CompleteUserInvitationDto extends CheckLinkDto {
  @PersonName()
  name: string;

  @IsString()
  @IsNotEmpty()
  password: string;

  @PhoneNumberField()
  phoneNumber?: string | null;
}
