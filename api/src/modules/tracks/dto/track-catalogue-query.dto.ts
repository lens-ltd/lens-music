import { IsEnum, IsOptional } from 'class-validator';
import { SearchQueryDto } from '../../../common/dto/pagination-query.dto';

export enum LyricsState {
  NONE = 'NONE',
  /** Words without times. */
  PLAIN = 'PLAIN',
  /** Every line that has words has its time. */
  SYNCED = 'SYNCED',
}

export class TrackCatalogueQueryDto extends SearchQueryDto {
  @IsOptional()
  @IsEnum(LyricsState)
  lyrics?: LyricsState;
}
