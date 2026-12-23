import { IsBoolean, IsEnum, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import { HttpUrl } from '../../../common/validation/fields';
import {
  DeliveryPartnerKind,
  DeliveryStatus,
  DeliveryType,
  InboundStatus,
} from '../../../constants/delivery.constants';

export class ListDeliveriesQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(DeliveryStatus)
  status?: DeliveryStatus;

  @IsOptional()
  @IsEnum(DeliveryType)
  type?: DeliveryType;

  @IsOptional()
  @IsUUID()
  partnerId?: string;

  @IsOptional()
  @IsUUID()
  releaseId?: string;
}

const INBOUND_STATUSES: InboundStatus[] = [
  'ACCEPTED',
  'REJECTED',
  'PROCESSING',
  'LIVE',
  'TAKEN_DOWN',
  'FAILED',
];

/** What an admin read on the recipient's side and records by hand. */
export class RecordDeliveryStatusDto {
  @IsIn(INBOUND_STATUSES)
  status!: InboundStatus;

  /** Absent when it holds for every store on the delivery. */
  @IsOptional()
  @IsUUID()
  storeId?: string;

  @IsOptional()
  @HttpUrl()
  @MaxLength(1024)
  storeUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  message?: string;
}

export class RequestTakedownDto {
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  reason!: string;
}

/**
 * Only names that start with PARTNER_, so a partner can never be pointed at
 * another secret of the API. The value itself is never sent, stored or shown.
 */
const SECRET_REF_PATTERN = /^(PARTNER_[A-Z0-9]+(_[A-Z0-9]+)*)?$/;
const SECRET_REF_MESSAGE =
  'secretRef must be the name of an environment variable that starts with PARTNER_';

export class UpdatePartnerDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  name?: string;

  /** The partner's DDEX party id; an empty string clears it. */
  @IsOptional()
  @Matches(/^(PADPIDA[a-zA-Z0-9]+)?$/, {
    message: 'recipientDpid must be a DDEX party id (PADPIDA…)',
  })
  @MaxLength(50)
  recipientDpid?: string;

  /** The NAME of the environment variable that holds the credential; empty clears it. */
  @IsOptional()
  @Matches(SECRET_REF_PATTERN, { message: SECRET_REF_MESSAGE })
  @MaxLength(100)
  secretRef?: string;

  @IsOptional()
  @IsBoolean()
  isSandbox?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreatePartnerDto {
  @Matches(/^[a-z0-9]+(-[a-z0-9]+)*$/, {
    message: 'slug must be lower-case letters, digits and hyphens',
  })
  @MaxLength(100)
  slug!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(255)
  name!: string;

  @IsEnum(DeliveryPartnerKind)
  kind!: DeliveryPartnerKind;

  @IsOptional()
  @Matches(/^(PADPIDA[a-zA-Z0-9]+)?$/, {
    message: 'recipientDpid must be a DDEX party id (PADPIDA…)',
  })
  @MaxLength(50)
  recipientDpid?: string;

  /** The NAME of the environment variable that holds the credential; empty clears it. */
  @IsOptional()
  @Matches(SECRET_REF_PATTERN, { message: SECRET_REF_MESSAGE })
  @MaxLength(100)
  secretRef?: string;
}

/** Which partner carries a store. */
export class SetStoreRouteDto {
  @IsUUID()
  partnerId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  partnerStoreCode?: string;
}
