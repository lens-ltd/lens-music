import { Injectable } from '@nestjs/common';
import { Delivery } from '../../../entities/delivery.entity';
import { DdexErnGeneratorService } from '../../ddex/ddex-ern-generator.service';
import { DdexPackageBuilder } from '../packaging/ddex-package.builder';
import {
  DeliveryAdapter,
  DeliveryContext,
  DeliveryIssue,
  DeliveryReceipt,
  StatusUpdate,
} from './delivery-adapter.interface';

/**
 * Builds the DDEX package and stops: an admin downloads the zip, uploads it
 * to the recipient by hand, and says so. Nothing leaves the API.
 */
@Injectable()
export class ManualAdapter implements DeliveryAdapter {
  readonly kind = 'MANUAL' as const;

  constructor(
    private readonly generator: DdexErnGeneratorService,
    private readonly packages: DdexPackageBuilder,
  ) {}

  async validate(ctx: DeliveryContext): Promise<DeliveryIssue[]> {
    const data = await this.generator.loadReleaseData(ctx.release.id);
    return this.generator.blockers(data, ctx.partner, ctx.deals);
  }

  private async buildPackage(ctx: DeliveryContext): Promise<DeliveryReceipt> {
    const data = await this.generator.loadReleaseData(ctx.release.id);
    const built = await this.packages.build(ctx, data);
    return {
      messageId: built.messageId,
      batchId: built.batchId,
      packageKey: built.packageKey,
      packageSizeBytes: built.packageSizeBytes,
      // Sent only once an admin has uploaded it and marked it so.
      sent: false,
    };
  }

  deliver(ctx: DeliveryContext): Promise<DeliveryReceipt> {
    return this.buildPackage(ctx);
  }

  update(ctx: DeliveryContext): Promise<DeliveryReceipt> {
    return this.buildPackage(ctx);
  }

  takedown(ctx: DeliveryContext): Promise<DeliveryReceipt> {
    return this.buildPackage(ctx);
  }

  /** A manual partner reports nothing; an admin records what the stores say. */
  async pollStatus(_delivery: Delivery): Promise<StatusUpdate[]> {
    return [];
  }
}
