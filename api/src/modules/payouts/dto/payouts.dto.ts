import { Transform } from 'class-transformer';
import { IsEnum, IsNotEmpty, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import { PayoutStatus } from '../../../entities/payout.entity';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

class CodeDto {
  /** From the authenticator app, or a recovery code. */
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  code!: string;
}

export class RequestPayoutDto extends CodeDto {
  @IsString()
  @Length(3, 3)
  currency!: string;

  /** Whole minor units, as text. */
  @IsString()
  @Matches(/^[1-9]\d{0,14}$/, { message: 'amountMinor must be a whole number above zero' })
  amountMinor!: string;
}

export class ApprovePayoutDto extends CodeDto {
  /** Whole units of the payout currency for one whole unit of the balance's. */
  @IsOptional()
  @IsString()
  @Matches(/^\d{1,9}(\.\d{1,12})?$/, { message: 'rate must be a number' })
  rate?: string;
}

export class PaidPayoutDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  reference!: string;
}

export class ClosePayoutDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;
}

export class ListPayoutsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(PayoutStatus)
  status?: PayoutStatus;
}
