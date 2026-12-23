import { Injectable, ValidationPipe } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import logger from '../../utils/logger';

/** Enough to find the caller that sends them; the names come from outside. */
const MAX_FIELDS = 10;
const MAX_NAME_LENGTH = 60;

/**
 * Checks every request against its class (SEC-4). A field the class does not
 * have is dropped and logged by name, never with its value. Once the log stays
 * quiet, `REFUSE_UNKNOWN_FIELDS=true` answers 400 instead.
 */
@Injectable()
export class RequestValidationPipe extends ValidationPipe {
  constructor() {
    super({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      forbidUnknownValues: false,
      // `dropUnknown` takes the field off the object it was found in. Answers hold messages only.
      validationError: { target: true },
    });
  }

  protected async validate(
    ...args: Parameters<ValidationPipe['validate']>
  ): Promise<ValidationError[]> {
    const errors = (await super.validate(...args)) as ValidationError[];
    if (process.env.REFUSE_UNKNOWN_FIELDS === 'true') return errors;
    const unknown: string[] = [];
    const rest = this.dropUnknown(errors, '', unknown);
    if (unknown.length > 0) {
      const fields = unknown.slice(0, MAX_FIELDS).map((name) => name.slice(0, MAX_NAME_LENGTH));
      logger.warn({ body: args[0].constructor.name, fields }, 'Unknown fields in a request');
    }
    return rest;
  }

  /** Removes unknown fields from what was sent, and the errors about them. */
  private dropUnknown(errors: ValidationError[], path: string, found: string[]): ValidationError[] {
    return errors.filter((error) => {
      const name = path + error.property;
      if (error.constraints?.whitelistValidation) {
        delete (error.target as Record<string, unknown>)[error.property];
        found.push(name);
        delete error.constraints.whitelistValidation;
      }
      error.children = this.dropUnknown(error.children ?? [], `${name}.`, found);
      return Object.keys(error.constraints ?? {}).length > 0 || error.children.length > 0;
    });
  }
}
