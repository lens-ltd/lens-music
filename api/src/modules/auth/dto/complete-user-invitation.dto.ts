import { IsNotEmpty, IsOptional, IsString, MinLength } from 'class-validator';
import { PersonName } from '../../../helpers/person-name.helper';
import { PhoneNumberField } from '../../../helpers/phone.helper';
import { CheckLinkDto } from './check-link.dto';

export class CompleteUserInvitationDto extends CheckLinkDto {
  @PersonName()
  name: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  password: string;

  @PhoneNumberField()
  phoneNumber?: string | null;
}
