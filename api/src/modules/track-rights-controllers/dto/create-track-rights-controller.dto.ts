import { IsEnum, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from "class-validator";
import { PercentageText, SmallObject, TerritoryList } from "../../../common/validation/fields";
import { UUID } from "../../../types/common.types";
import { RightType } from "../../../constants/ddex.constants";

export class CreateTrackRightsControllerDto {
  @IsOptional()
  @IsUUID()
  contributorId?: UUID;

  @IsOptional()
  @IsUUID()
  labelId?: UUID;

  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  controllerName!: string;

  @IsNotEmpty()
  @IsEnum(RightType)
  rightType!: RightType;

  @TerritoryList()
  territories!: string[];

  @IsOptional()
  @IsString()
  @PercentageText()
  rightSharePercentage?: string;

  @IsOptional()
  @SmallObject()
  delegatedUsageRights?: Record<string, unknown>;
}
