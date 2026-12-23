import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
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

/** How a partner is reached. An empty string clears a setting. */
export class PartnerConnectionDto {
  @IsOptional()
  @Matches(/^([a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+)?$/i, {
    message: 'host must be a host name, e.g. sftp.partner.example',
  })
  @MaxLength(253)
  host?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  port?: number;

  @IsOptional()
  @Matches(/^[\w.@-]*$/, { message: 'username may hold letters, digits and . _ - @' })
  @MaxLength(100)
  username?: string;

  /** The folder the partner leaves its answers in. */
  @IsOptional()
  @Matches(/^(?!.*(^|\/)\.\.(\/|$))[\w./ -]*$/, { message: 'ackPath must be a folder path without ..' })
  @MaxLength(500)
  ackPath?: string;

  /** The folder batches go in; the login folder when empty. */
  @IsOptional()
  @Matches(/^(?!.*(^|\/)\.\.(\/|$))[\w./ -]*$/, { message: 'basePath must be a folder path without ..' })
  @MaxLength(500)
  basePath?: string;

  @IsOptional()
  @Matches(/^(SHA256:[A-Za-z0-9+/]{43})?$/, {
    message: 'hostKey must be a key fingerprint that starts with SHA256:',
  })
  @MaxLength(50)
  hostKey?: string;

  /** The address of the partner's API. */
  @IsOptional()
  @Matches(/^(https:\/\/[a-z0-9.-]+(:\d{1,5})?(\/[\w./-]*)?)?$/i, {
    message: 'baseUrl must be an https address',
  })
  @MaxLength(500)
  baseUrl?: string;
}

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
  @ValidateNested()
  @Type(() => PartnerConnectionDto)
  connection?: PartnerConnectionDto;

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
