import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../entities/user.entity';
import { UUID } from '../../types/common.types';
import { NotificationEvent } from './notification-events';

export interface NotificationSetting {
  event: NotificationEvent;
  email: boolean;
}

/** Which emails each person wants (ACCT-2). Everything is on until they turn it off. */
@Injectable()
export class NotificationsService {
  constructor(@InjectRepository(User) private readonly users: Repository<User>) {}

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
