import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from "class-validator";
import { UUID } from "../../../types/common.types";

export class CreateTrackDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  titleVersion?: string;

  @IsUUID()
  @IsNotEmpty()
  releaseId!: UUID;
}
