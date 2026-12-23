import { IsString, Length } from 'class-validator';

/** The secret part of a link that was emailed. It travels in the body, so no log keeps it. */
export class CheckLinkDto {
  @IsString()
  @Length(32, 128)
  token!: string;
}
