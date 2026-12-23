import { IsIn } from 'class-validator';
import { UserStatus } from '../../../constants/user.constants';

export class SetUserStatusDto {
  @IsIn([UserStatus.ACTIVE, UserStatus.INACTIVE])
  status!: UserStatus;
}
