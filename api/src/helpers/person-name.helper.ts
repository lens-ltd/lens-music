import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsString, Length, Matches } from 'class-validator';

/** A person's name: 1 to 100 characters of plain text, with no markup or link. */
export const PersonName = () =>
  applyDecorators(
    Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)),
    IsString(),
    Length(1, 100, { message: 'Name must be between 1 and 100 characters' }),
    Matches(/^(?!.*:\/\/)[^<>\p{Cc}]*$/u, { message: 'Name cannot contain links or the characters < and >' }),
  );
