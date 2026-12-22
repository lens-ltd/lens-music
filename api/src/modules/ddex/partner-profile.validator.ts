import { Injectable } from '@nestjs/common';
import { DeliveryIssue } from '../delivery/adapters/delivery-adapter.interface';
import { ErnContext } from './interfaces/ern-context.interface';

/** A rule a recipient sets that the schema cannot express. */
export interface PartnerProfileRule {
  code: string;
  check(ctx: ErnContext): string | null;
}

const MIN_COVER_PIXELS = 3000;

/**
 * Rules every recipient is known to apply. They are the starting set; a
 * partner's own rules are added under its slug once it publishes them.
 */
const COMMON_RULES: PartnerProfileRule[] = [
  {
    code: 'cover.tooSmall',
    check: (ctx) => {
      const cover = ctx.coverFile;
      if (!cover?.width || !cover?.height) return null;
      return cover.width < MIN_COVER_PIXELS || cover.height < MIN_COVER_PIXELS
        ? `The cover is ${cover.width}×${cover.height}; stores ask for at least ${MIN_COVER_PIXELS}×${MIN_COVER_PIXELS}`
        : null;
    },
  },
  {
    code: 'cover.notSquare',
    check: (ctx) => {
      const cover = ctx.coverFile;
      if (!cover?.width || !cover?.height) return null;
      return cover.width !== cover.height ? 'The cover is not square' : null;
    },
  },
];

const RULES_BY_PARTNER: Record<string, PartnerProfileRule[]> = {};

/**
 * The second layer of validation (DDEX-7): per-recipient rules on top of the
 * schema. The first signed partner's rules go in `RULES_BY_PARTNER`.
 */
@Injectable()
export class PartnerProfileValidator {
  validate(partnerSlug: string, ctx: ErnContext): DeliveryIssue[] {
    const rules = [...COMMON_RULES, ...(RULES_BY_PARTNER[partnerSlug] ?? [])];
    const issues: DeliveryIssue[] = [];
    for (const rule of rules) {
      const message = rule.check(ctx);
      if (message) issues.push({ code: rule.code, message });
    }
    return issues;
  }
}
