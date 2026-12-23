import { NotificationKind } from '../../entities/notification.entity';
import { tellPerson } from '../notifications/tell-person';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, EntityManager } from 'typeorm';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { errorText } from '../../common/safe-log';
import { canInWorkspace } from '../../common/workspace-scope';
import { LedgerAccountKind, LedgerTransactionKind } from '../../entities/ledger.entity';
import { Payout, PayoutStatus } from '../../entities/payout.entity';
import { User } from '../../entities/user.entity';
import { Workspace } from '../../entities/workspace.entity';
import { parseDecimal } from '../../helpers/money';
import { getPagination, getPagingData } from '../../helpers/pagination.helper';
import { UUID } from '../../types/common.types';
import { MfaService } from '../auth/mfa.service';
import { EmailService } from '../email/email.service';
import { LedgerService } from '../ledger/ledger.service';
import { ApprovePayoutDto, ListPayoutsQueryDto, RequestPayoutDto } from './dto/payouts.dto';
import { PAYOUT_PROVIDER, PayoutProvider } from './payout-provider';

/**
 * Paying owners (MONEY-7). An owner asks, someone in finance who has no part
 * in the workspace approves, and both prove who they are with a code. The
 * money leaves the balance on approval and comes back if it does not arrive.
 */
@Injectable()
export class PayoutsService {
  private readonly logger = new Logger(PayoutsService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly ledger: LedgerService,
    private readonly mfa: MfaService,
    private readonly email: EmailService,
    private readonly config: ConfigService,
    @Inject(PAYOUT_PROVIDER) private readonly provider: PayoutProvider,
  ) {}

  /** Off until the owner of Lens Music turns it on. */
  get isOpen(): boolean {
    return this.config.get('PAYOUTS_ENABLED') === 'true';
  }

  private assertOpen(): void {
    if (!this.isOpen) throw new ConflictException('Payouts are not open yet');
  }

  private assertOwner(workspaceId: UUID, user: AuthUser): void {
    if (!canInWorkspace(user, workspaceId, 'VIEW')) throw new NotFoundException('Workspace not found');
    if (!canInWorkspace(user, workspaceId, 'MANAGE')) {
      throw new ForbiddenException('Only an owner of this workspace can see or ask for its payouts');
    }
  }

  private async assertCode(user: AuthUser, code: string): Promise<void> {
    if (!(await this.mfa.isOn(user.id))) {
      throw new BadRequestException('Turn on two-step sign-in first, under Settings, Security');
    }
    await this.mfa.assertCode(user.id, code);
  }

  private view({ conversionId: _c, transactionId: _t, requestedById: _r, approvedById: _a, workspace, ...payout }: Payout) {
    return { ...payout, workspace: workspace && { id: workspace.id, name: workspace.name } };
  }

  /** For the owners. */
  async ofWorkspace(workspaceId: UUID, user: AuthUser) {
    this.assertOwner(workspaceId, user);
    const payouts = await this.dataSource
      .getRepository(Payout)
      .find({ where: { workspaceId }, order: { createdAt: 'DESC' }, take: 50 });
    return { isOpen: this.isOpen, payouts: payouts.map((payout) => this.view(payout)) };
  }

  /** For finance. `isYours` marks what this person may not decide. */
  async list({ page, size, status }: ListPayoutsQueryDto, user: AuthUser) {
    const { take, skip } = getPagination({ page, size });
    const [rows, count] = await this.dataSource.getRepository(Payout).findAndCount({
      where: status ? { status } : {},
      relations: { workspace: true },
      order: { createdAt: 'DESC', id: 'ASC' },
      take,
      skip,
    });
    const views = rows.map((payout) => ({ ...this.view(payout), isYours: this.isPartOf(payout, user) }));
    return { isOpen: this.isOpen, ...getPagingData({ data: [views, count], size: take, page }) };
  }

  async request(workspaceId: UUID, dto: RequestPayoutDto, user: AuthUser) {
    this.assertOwner(workspaceId, user);
    this.assertOpen();
    const workspace = await this.dataSource.getRepository(Workspace).findOneByOrFail({ id: workspaceId });
    if (!workspace.payoutCurrency) throw new BadRequestException('Choose what to be paid in first');
    await this.dataSource.transaction((manager) => this.assertBalance(manager, workspaceId, dto.currency, dto.amountMinor));
    await this.assertCode(user, dto.code);
    const added = await this.dataSource
      .createQueryBuilder()
      .insert()
      .into(Payout)
      .values({
        workspaceId,
        currency: dto.currency,
        amountMinor: dto.amountMinor,
        paidCurrency: workspace.payoutCurrency,
        provider: this.provider.name,
        requestedById: user.id,
      })
      // Asked twice at the same moment.
      .orIgnore()
      .returning('id')
      .execute();
    if (!(added.raw as unknown[]).length) throw new ConflictException('A payout is already waiting for approval');
    return this.ofWorkspace(workspaceId, user);
  }

  async cancel(workspaceId: UUID, id: UUID, user: AuthUser) {
    this.assertOwner(workspaceId, user);
    const payouts = this.dataSource.getRepository(Payout);
    if (!(await payouts.existsBy({ id, workspaceId }))) throw new NotFoundException('Payout not found');
    const cancelled = await payouts
      .update({ id, workspaceId, status: PayoutStatus.REQUESTED }, { status: PayoutStatus.CANCELLED, closedAt: new Date() });
    if (!cancelled.affected) throw new ConflictException('This payout can no longer be cancelled');
    return this.ofWorkspace(workspaceId, user);
  }

  async approve(id: UUID, dto: ApprovePayoutDto, user: AuthUser): Promise<void> {
    this.assertOpen();
    const asked = await this.find(id);
    this.assertMayDecide(asked, user);
    this.assertStatus(asked, PayoutStatus.REQUESTED);
    const converts = asked.currency !== asked.paidCurrency;
    const rate = dto.rate ? parseDecimal(dto.rate) : null;
    if (converts && !rate) throw new BadRequestException('Type the exchange rate');
    if (!converts && dto.rate) throw new BadRequestException('This payout needs no exchange rate');
    await this.assertCode(user, dto.code);

    const approved = await this.dataSource.transaction(async (manager) => {
      const payout = await this.lock(manager, id, PayoutStatus.REQUESTED);
      const accountId = await this.assertBalance(manager, payout.workspaceId, payout.currency, payout.amountMinor);
      const amount = BigInt(payout.amountMinor);
      const conversion =
        converts && rate
          ? await this.ledger.convert(manager, {
              accountId, from: payout.currency, to: payout.paidCurrency, amount, rate, actorId: user.id,
            })
          : null;
      const paid = conversion?.amount ?? amount;
      if (paid <= 0n) throw new BadRequestException('At this rate nothing would be paid');
      const transactionId = await this.ledger.open(manager, { kind: LedgerTransactionKind.PAYOUT, actorId: user.id });
      await this.ledger.write(manager, transactionId, [
        { accountId, currency: payout.paidCurrency, amount: -paid },
        {
          accountId: await this.ledger.accountOf(manager, { kind: LedgerAccountKind.PAID_OUT }),
          currency: payout.paidCurrency,
          amount: paid,
        },
      ]);
      return manager.getRepository(Payout).save({
        ...payout,
        status: PayoutStatus.APPROVED,
        approvedById: user.id,
        rate: dto.rate ?? null,
        paidMinor: String(paid),
        conversionId: conversion?.transactionId ?? null,
        transactionId,
      });
    });
    // After the commit: money must not move for an approval that was rolled back.
    const { reference } = await this.provider.payout({
      payoutId: id,
      recipient: await this.provider.createRecipient(approved.workspaceId),
      currency: approved.paidCurrency,
      amountMinor: approved.paidMinor as string,
    });
    if (reference) await this.dataSource.getRepository(Payout).update(id, { reference });
  }

  async decline(id: UUID, reason: string, user: AuthUser): Promise<void> {
    await this.close(id, PayoutStatus.REQUESTED, { status: PayoutStatus.DECLINED, reason }, user);
  }

  async markPaid(id: UUID, reference: string, user: AuthUser): Promise<void> {
    await this.close(id, PayoutStatus.APPROVED, { status: PayoutStatus.PAID, reference }, user);
  }

  /** It did not arrive: the money goes back into the balance it came from. */
  async markFailed(id: UUID, reason: string, user: AuthUser): Promise<void> {
    await this.close(id, PayoutStatus.APPROVED, { status: PayoutStatus.FAILED, reason }, user, async (manager, payout) => {
      for (const transactionId of [payout.transactionId, payout.conversionId]) {
        if (transactionId) await this.ledger.reverse(manager, transactionId, user.id);
      }
    });
  }

  private async close(
    id: UUID,
    from: PayoutStatus,
    change: Pick<Payout, 'status'> & Partial<Pick<Payout, 'reason' | 'reference'>>,
    user: AuthUser,
    also?: (manager: EntityManager, payout: Payout) => Promise<void>,
  ): Promise<void> {
    this.assertMayDecide(await this.find(id), user);
    const payout = await this.dataSource.transaction(async (manager) => {
      const locked = await this.lock(manager, id, from);
      await also?.(manager, locked);
      return manager.getRepository(Payout).save({ ...locked, ...change, closedAt: new Date() });
    });
    try {
      const kind = {
        [PayoutStatus.PAID]: NotificationKind.PAYOUT_PAID,
        [PayoutStatus.DECLINED]: NotificationKind.PAYOUT_DECLINED,
        [PayoutStatus.FAILED]: NotificationKind.PAYOUT_FAILED,
      }[payout.status as string];
      if (kind) await tellPerson(this.dataSource.manager, { userId: payout.requestedById }, { kind, path: '/earnings' });
      const person = await this.dataSource.getRepository(User).findOneBy({ id: payout.requestedById });
      if (person?.email) await this.email.sendPayoutEmail({ to: person.email, status: payout.status, reason: payout.reason });
    } catch (error) {
      this.logger.warn(`The email about a payout was not sent: ${errorText(error)}`);
    }
  }

  private async find(id: UUID): Promise<Payout> {
    const payout = await this.dataSource.getRepository(Payout).findOneBy({ id });
    if (!payout) throw new NotFoundException('Payout not found');
    return payout;
  }

  /** Nobody decides about money that is theirs, whatever their role. */
  private isPartOf(payout: Payout, user: AuthUser): boolean {
    return payout.requestedById === user.id || canInWorkspace(user, payout.workspaceId, 'VIEW');
  }

  private assertMayDecide(payout: Payout, user: AuthUser): void {
    if (this.isPartOf(payout, user)) throw new ForbiddenException('Someone else must decide about this payout');
  }

  private assertStatus(payout: Payout, status: PayoutStatus): void {
    if (payout.status !== status) throw new ConflictException('This payout has already moved on. Open it again.');
  }

  private async lock(manager: EntityManager, id: UUID, status: PayoutStatus): Promise<Payout> {
    const payout = await manager
      .getRepository(Payout)
      .findOneOrFail({ where: { id }, lock: { mode: 'pessimistic_write' } });
    this.assertStatus(payout, status);
    return payout;
  }

  /** Payouts of one workspace take turns, so two cannot spend the same money. */
  private async assertBalance(manager: EntityManager, workspaceId: UUID, currency: string, amount: string): Promise<UUID> {
    await manager.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`balance ${workspaceId}`]);
    const accountId = await this.ledger.accountOf(manager, { kind: LedgerAccountKind.WORKSPACE, id: workspaceId });
    const balance = (await this.ledger.balances(accountId, manager)).find((item) => item.currency === currency);
    if (BigInt(balance?.amountMinor ?? 0) < BigInt(amount)) throw new ConflictException('The balance is lower than this');
    return accountId;
  }
}
