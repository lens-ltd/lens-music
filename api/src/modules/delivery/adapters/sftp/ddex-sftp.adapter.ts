import { Injectable, Logger } from '@nestjs/common';
import { join, posix } from 'path';
import { Delivery } from '../../../../entities/delivery.entity';
import { DeliveryPartner } from '../../../../entities/delivery-partner.entity';
import { DdexErnGeneratorService } from '../../../ddex/ddex-ern-generator.service';
import { DdexPackageBuilder } from '../../packaging/ddex-package.builder';
import {
  DeliveryAdapter,
  DeliveryBlockedError,
  DeliveryContext,
  DeliveryIssue,
  DeliveryReceipt,
  RemoteFile,
  StatusUpdate,
} from '../delivery-adapter.interface';
import { MAX_INBOUND_BYTES } from '../../inbound/partner-xml';
import { hostProblem } from '../partner-hosts';
import { PartnerSecrets } from '../partner-secrets';
import { SftpSession, SftpSetupError, SftpTarget } from './sftp.client';

const MAX_FILES_PER_RUN = 200;

/**
 * Sends a DDEX batch over SFTP. Audio and artwork go first, then the message,
 * then the file that says the batch is complete. A delivery counts as sent
 * only after that last file is seen on the server.
 */
@Injectable()
export class DdexSftpAdapter implements DeliveryAdapter {
  readonly kind = 'DDEX_SFTP' as const;
  private readonly logger = new Logger(DdexSftpAdapter.name);

  constructor(
    private readonly generator: DdexErnGeneratorService,
    private readonly packages: DdexPackageBuilder,
    private readonly secrets: PartnerSecrets,
  ) {}

  /** What the partner's settings still miss, in words an admin can act on. */
  private setupProblems(partner: DeliveryPartner): string[] {
    const { host, username, hostKey } = partner.config ?? {};
    return [
      hostProblem(host, this.secrets.hostPolicy()),
      username ? null : 'The partner has no user name',
      hostKey ? null : "The partner has no server key; ask them for its fingerprint",
      this.secrets.find(partner) ? null : 'The credential variable is missing or empty',
    ].filter((problem): problem is string => problem !== null);
  }

  async validate(ctx: DeliveryContext): Promise<DeliveryIssue[]> {
    const data = await this.generator.loadReleaseData(ctx.release.id);
    return [
      ...this.setupProblems(ctx.partner).map((message) => ({ code: 'partner.setup', message })),
      ...this.generator.blockers(data, ctx.partner, ctx.deals),
    ];
  }

  async openSession(partner: DeliveryPartner): Promise<SftpSession> {
    const problems = this.setupProblems(partner);
    if (problems.length) {
      throw new DeliveryBlockedError(`${partner.name} is not set up yet`, 'adapter', problems);
    }
    const { host, port, username, hostKey } = partner.config;
    try {
      return await SftpSession.open({
        host,
        port: port ?? 22,
        username,
        hostKey,
        privateKey: this.secrets.get(partner),
        policy: this.secrets.hostPolicy(),
      } as SftpTarget);
    } catch (error) {
      if (error instanceof SftpSetupError) {
        this.logger.error(`SFTP to ${partner.slug} refused: ${error.message}`);
        throw new DeliveryBlockedError(`Lens cannot connect to ${partner.name}`, 'sending', [
          error.message,
        ]);
      }
      throw error;
    }
  }

  private async send(ctx: DeliveryContext): Promise<DeliveryReceipt> {
    const { partner } = ctx;
    const data = await this.generator.loadReleaseData(ctx.release.id);
    const built = await this.packages.build(ctx, data, new Date(), async (folder, entries) => {
      const session = await this.openSession(partner);
      const base = partner.config.basePath || '.';
      try {
        // In the order they were written: the manifest is the last one.
        for (const entry of entries) {
          await session.upload(join(folder, entry), posix.join(base, entry));
        }
        const last = posix.join(base, entries[entries.length - 1]);
        if ((await session.size(last)) === null) {
          throw new Error('The end of the batch is not on the partner server');
        }
      } finally {
        session.close();
      }
    });
    return {
      messageId: built.messageId,
      batchId: built.batchId,
      packageKey: built.packageKey,
      packageSizeBytes: built.packageSizeBytes,
      sent: true,
    };
  }

  deliver(ctx: DeliveryContext): Promise<DeliveryReceipt> {
    return this.send(ctx);
  }

  update(ctx: DeliveryContext): Promise<DeliveryReceipt> {
    return this.send(ctx);
  }

  takedown(ctx: DeliveryContext): Promise<DeliveryReceipt> {
    return this.send(ctx);
  }

  async fetchInbound(
    partner: DeliveryPartner,
    isKnown: (file: RemoteFile) => boolean,
    keep: (file: RemoteFile & { content: Buffer }) => Promise<void>,
  ): Promise<void> {
    const folder = partner.config.ackPath as string;
    const session = await this.openSession(partner);
    try {
      const found = (await session.list(folder)).filter((file) => !isKnown(file));
      const fresh = found.filter((file) => file.sizeBytes <= MAX_INBOUND_BYTES);
      if (fresh.length < found.length) {
        this.logger.error(`${found.length - fresh.length} file(s) of ${partner.slug} are too large and were left there`);
      }
      // The rest is for the next run.
      for (const file of fresh.slice(0, MAX_FILES_PER_RUN)) {
        const content = await session.read(posix.join(folder, file.name), MAX_INBOUND_BYTES);
        // Still being written by the partner: it is complete next time.
        if (content.length === file.sizeBytes) await keep({ ...file, content });
      }
    } finally {
      session.close();
    }
  }

  /** What the partner says arrives as files, not as answers. */
  async pollStatus(_delivery: Delivery): Promise<StatusUpdate[]> {
    return [];
  }
}
