import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '../../helpers/pagination.helper';

/** An empty value means the default, as when the field is left out. */
const toNumber = (fallback: number) =>
  Transform(({ value }) => (value === '' || value === undefined ? fallback : Number(value)));

/** The page of a list (SEC-7). Every list that takes one extends this. */
export class PaginationQueryDto {
  @IsOptional()
  @toNumber(0)
  @IsInt()
  @Min(0)
  @Max(100_000)
  page = 0;

  @IsOptional()
  @toNumber(DEFAULT_PAGE_SIZE)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  size = DEFAULT_PAGE_SIZE;
}

/** A list that can be searched too. */
export class SearchQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  searchKey?: string;
}
