import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { ContributorType } from '../../../constants/contributor.constants';
import { Gender } from '../../../constants/person.constants';
import { UserStatus } from '../../../constants/user.constants';
import { ContributorProfileLinkItemDto } from './contributor-profile-link.dto';
import { UUID } from '../../../types/common.types';
import { PhoneNumberField } from '../../../helpers/phone.helper';

export class CreateContributorDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @IsEmail({}, { message: 'Invalid email address' })
  email?: string;

  @PhoneNumberField()
  phoneNumber?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  country?: string;

  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;

  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;

  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  displayName!: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ContributorProfileLinkItemDto)
  @ArrayMaxSize(30)
  profileLinks?: ContributorProfileLinkItemDto[];

  @IsOptional()
  @IsEnum(UserStatus)
  status?: UserStatus;

  @IsOptional()
  @IsEnum(ContributorType)
  type?: ContributorType;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  ipn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  ipi?: string;

  @IsOptional()
  @IsString()
  @MaxLength(25)
  isni?: string;

  @IsOptional()
  @IsUUID()
  parentContributorId?: UUID;
}
