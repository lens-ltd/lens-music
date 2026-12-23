import { ArrayMaxSize, IsArray, IsEmail, IsOptional, IsUUID } from 'class-validator';

export class CreateUserInvitationDto {
  @IsEmail()
  email: string;

  /** Roles the person starts with. Needs ASSIGN_ROLE; empty means the sign-up default. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID('all', { each: true })
  roleIds?: string[];
}
