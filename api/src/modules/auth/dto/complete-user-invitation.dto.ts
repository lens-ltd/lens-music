import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { MAX_PASSWORD_LENGTH } from '../../../common/validation/fields';
import { PersonName } from '../../../helpers/person-name.helper';
import { PhoneNumberField } from '../../../helpers/phone.helper';
import { CheckLinkDto } from './check-link.dto';

export class CompleteUserInvitationDto extends CheckLinkDto {
  @PersonName()
  name: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_PASSWORD_LENGTH)
  password: string;

  @PhoneNumberField()
  phoneNumber?: string | null;
}
