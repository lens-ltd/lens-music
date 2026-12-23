import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, LessThan, Repository } from 'typeorm';
import { Notification } from '../../entities/notification.entity';
import { User } from '../../entities/user.entity';
import { UUID } from '../../types/common.types';
import { JOB_QUEUE, JobQueue } from '../queue/job-queue';
import { NotificationEvent } from './notification-events';

export interface NotificationSetting {
  event: NotificationEvent;
  email: boolean;
}

const KEEP_DAYS = 90;
/** What the bell lists: the newest. Older ones can be found where they happened. */
const LISTED = 30;

/** Which emails each person wants (ACCT-2), all until they turn one off, and what the bell shows them (UI-6). */
@Injectable()
export class NotificationsService implements OnModuleInit {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Notification) private readonly notifications: Repository<Notification>,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
  ) {}

  onModuleInit() {
    this.queue.registerRecurring('notifications.forget-old', '20 3 * * *', () => this.removeOld());
  }

  async removeOld(): Promise<void> {
    await this.notifications.delete({ createdAt: LessThan(new Date(Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000)) });
  }

  async list(userId: UUID): Promise<{ rows: Notification[]; unread: number }> {
    const [rows, unread] = await Promise.all([
      this.notifications.find({
        where: { userId },
        select: { id: true, createdAt: true, kind: true, subject: true, path: true, readAt: true },
        order: { createdAt: 'DESC', id: 'ASC' },
        take: LISTED,
      }),
      this.notifications.count({ where: { userId, readAt: IsNull() } }),
    ]);
    return { rows, unread };
  }

  /** Marks what the person has been shown. One that came in since stays unread. */
  async markRead(userId: UUID, until: Date): Promise<void> {
    await this.notifications.query(
      `UPDATE "notifications" SET "read_at" = now()
        WHERE "user_id" = $1 AND "read_at" IS NULL AND date_trunc('milliseconds', "created_at") <= $2`,
      [userId, until],
    );
  }

  private async turnedOff(userId: UUID): Promise<string[]> {
    const user = await this.users.findOne({ where: { id: userId }, select: { id: true, emailsOff: true } });
    return user?.emailsOff ?? [];
  }

  async settings(userId: UUID): Promise<NotificationSetting[]> {
    const off = await this.turnedOff(userId);
    return Object.values(NotificationEvent).map((event) => ({ event, email: !off.includes(event) }));
  }

  /** One statement, so two changes at the same moment both count. */
  async set(userId: UUID, { event, email }: NotificationSetting): Promise<NotificationSetting[]> {
    const removed = `array_remove("emails_off", $2::varchar)`;
    await this.users.query(
      `UPDATE "user" SET "emails_off" = ${email ? removed : `array_append(${removed}, $2::varchar)`} WHERE "id" = $1`,
      [userId, event],
    );
    return this.settings(userId);
  }

  async wantsEmail(userId: UUID, event: NotificationEvent): Promise<boolean> {
    return !(await this.turnedOff(userId)).includes(event);
  }
}
