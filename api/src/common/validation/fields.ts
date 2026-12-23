import { applyDecorators } from '@nestjs/common';
import { ArrayMaxSize, IsArray, IsString, isURL, IsUrl, Matches, MaxLength, ValidateBy } from 'class-validator';

/** The longest address the API stores or follows. */
export const MAX_URL_LENGTH = 2048;
/** Longer than any password the rule for new ones allows; only stops abuse. */
export const MAX_PASSWORD_LENGTH = 1024;
export const MAX_YEAR = 9999;
export const DAY_MS = 24 * 60 * 60 * 1000;

/** An address that is safe to show as a link: http or https, nothing else. */
export const HttpUrl = (options: { each?: boolean } = {}) =>
  applyDecorators(
    IsUrl(
      { protocols: ['http', 'https'], require_protocol: true },
      { ...options, message: 'Enter a full web address that starts with https://' },
    ),
    MaxLength(MAX_URL_LENGTH, options),
  );

/**
 * A web address, or the artist's id or handle at that store or network, which
 * the form also takes. Neither can carry another scheme, such as `javascript:`.
 */
export const HttpUrlOrId = () =>
  applyDecorators(
    MaxLength(MAX_URL_LENGTH),
    ValidateBy({
      name: 'httpUrlOrId',
      validator: {
        validate: (value: unknown) =>
          isURL(value as string, { protocols: ['http', 'https'], require_protocol: true }) ||
          (typeof value === 'string' && /^(spotify:artist:)?@?[\w.-]{1,100}$/.test(value)),
        defaultMessage: () => 'Enter a full web address that starts with https://, or an artist ID',
      },
    }),
  );

/** Territory codes: every country, the groups and "Worldwide" fit in the limit. */
export const TerritoryList = () =>
  applyDecorators(IsArray(), ArrayMaxSize(260), IsString({ each: true }), MaxLength(20, { each: true }));

/** A number sent as text, for a `numeric` column. Empty clears it. */
export const DecimalText = (whole: number, decimals: number) =>
  Matches(new RegExp(`^(\\d{1,${whole}}(\\.\\d{1,${decimals}})?)?$`), {
    message: `$property must be a number with at most ${whole} digits and ${decimals} decimals`,
  });

/** A share of 100, as text with at most two decimals. */
export const PercentageText = () =>
  Matches(/^(100(\.0{1,2})?|\d{1,2}(\.\d{1,2})?)?$/, { message: '$property must be between 0 and 100' });

/** A free-form object, kept small. */
export const SmallObject = (maxLength = 5000) =>
  ValidateBy({
    name: 'smallObject',
    constraints: [maxLength],
    validator: {
      validate: (value: unknown) =>
        typeof value === 'object' && value !== null && !Array.isArray(value) && JSON.stringify(value).length <= maxLength,
      defaultMessage: () => '$property must be an object and not too large',
    },
  });
