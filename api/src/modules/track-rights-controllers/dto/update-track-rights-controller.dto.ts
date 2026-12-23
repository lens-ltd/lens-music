import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from "class-validator";
import { PercentageText, SmallObject, TerritoryList } from "../../../common/validation/fields";
import { UUID } from "../../../types/common.types";
import { RightType } from "../../../constants/ddex.constants";

export class UpdateTrackRightsControllerDto {
  @IsOptional()
  @IsUUID()
  contributorId?: UUID;

  @IsOptional()
  @IsUUID()
  labelId?: UUID;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  controllerName?: string;

  @IsOptional()
  @IsEnum(RightType)
  rightType?: RightType;

  @IsOptional()
  @TerritoryList()
  territories?: string[];

  @IsOptional()
  @IsString()
  @PercentageText()
  rightSharePercentage?: string;

  @IsOptional()
  @SmallObject()
  delegatedUsageRights?: Record<string, unknown>;
}
