import { UUID } from '../../types/common.types';
import {
  BadGatewayException,
  ForbiddenException,
  HttpException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { DataSource, EntityManager, In, IsNull, Repository } from 'typeorm';
import { createHash, randomBytes } from 'crypto';
import { User } from '../../entities/user.entity';
import { comparePasswords, comparePasswordsEvenly, hashPassword, isWeakHash } from '../../helpers/encryptions.helper';
import {
  AppError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../helpers/errors.helper';
import { UserStatus } from '../../constants/user.constants';
import { InvitationStatus } from '../../constants/invitation.constants';
import { UserInvitation } from '../../entities/user-invitation.entity';
import { EmailVerificationToken } from '../../entities/email-verification-token.entity';
import { PasswordResetToken } from '../../entities/password-reset-token.entity';
import { UserService } from '../users/users.service';
import { EmailService } from '../email/email.service';
import { SecurityNoticesService } from '../email/security-notices.service';
import { getPagination, getPagingData, Pagination } from '../../helpers/pagination.helper';
import { Role } from '../../entities/role.entity';
import { UserRole } from '../../entities/user-role.entity';
import { PERMISSIONS } from '../../constants/permission.constants';
import { DEFAULT_SIGNUP_ROLE } from '../../constants/system-roles.constants';
import { PermissionResolver, ResolvedAccess, ResolvedWorkspace } from '../access/permission-resolver.service';
import { OpenSession, SessionClient, SessionsService } from '../access/sessions.service';
import { SessionEndReason } from '../../entities/session.entity';
import { errorText } from '../../common/safe-log';
import { AccessTokenClaims } from '../../constants/token.constants';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { WorkspaceMembershipService } from '../access/workspace-membership.service';
import { RoleGrantService } from '../access/role-grant.service';
import { JOB_QUEUE, JobQueue } from '../queue/job-queue';
import { MfaService } from './mfa.service';
import { MfaSignInDto } from './dto/mfa.dto';
import { SignInAttemptsService } from './sign-in-attempts.service';
import { passwordProblem } from '../../helpers/password-policy.helper';
import { ChangePasswordDto } from './dto/change-password.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';

/** Who a challenge is for: only the code step takes it, and that step takes nothing else. */
const CHALLENGE_AUDIENCE = 'lens-music-mfa';

const CONFIRM_EMAIL_JOB = 'auth.confirm-email';
const ACCOUNT_EXISTS_JOB = 'auth.account-exists';
const PASSWORD_RESET_JOB = 'auth.password-reset';

/** User fields returned to the client, with the roles held and what they allow. */
export type AuthResponseUser = Pick<
  User,
  'id' | 'name' | 'email' | 'phoneNumber' | 'country' | 'gender' | 'dateOfBirth' | 'status' | 'avatarUrl' | 'createdAt'
> & {
  mustChangePassword: boolean;
  workspaces: ResolvedWorkspace[];
  emailVerified: boolean;
  mustSetUpMfa: boolean;
  mfa: ResolvedAccess['mfa'];
  roles: Array<{ id: string; name: string }>;
  permissions: string[];
};

/** The refresh token goes into a cookie, never into the body of an answer. */
export interface SignedIn {
  user: AuthResponseUser;
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class AuthService implements OnModuleInit {
  /** Compared against when there is no account. Made at the same cost as a real one. */
  private readonly unusedHash = hashPassword(randomBytes(16).toString('hex'));
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(UserInvitation)
    private readonly userInvitationRepository: Repository<UserInvitation>,
    @InjectRepository(PasswordResetToken)
    private readonly passwordResetRepository: Repository<PasswordResetToken>,
    @InjectRepository(EmailVerificationToken)
    private readonly emailVerificationRepository: Repository<EmailVerificationToken>,
    private readonly userService: UserService,
    private readonly emailService: EmailService,
    private readonly notices: SecurityNoticesService,
    private readonly jwtService: JwtService,
    private readonly dataSource: DataSource,
    private readonly resolver: PermissionResolver,
    private readonly roleGrants: RoleGrantService,
    private readonly workspaceMembership: WorkspaceMembershipService,
    private readonly sessions: SessionsService,
    private readonly mfa: MfaService,
    private readonly attempts: SignInAttemptsService,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
  ) {}

  /** The payloads name the account, never a link: the queue keeps them in the database. */
  onModuleInit() {
    const withUser = (send: (user: User) => Promise<void>) => async ({ userId }: { userId: string }) => {
      const user = await this.userRepository.findOne({ where: { id: userId } });
      if (user?.email) await send(user);
    };
    this.queue.register(
      CONFIRM_EMAIL_JOB,
      withUser(async (user) => {
        if (!user.emailVerifiedAt) await this.sendEmailVerification(user);
      }),
    );
    this.queue.register(
      ACCOUNT_EXISTS_JOB,
      withUser((user) => this.emailService.sendAccountExistsEmail({ to: user.email as string })),
    );
    this.queue.register<{ email: string }>(PASSWORD_RESET_JOB, ({ email }) => this.sendPasswordReset(email));
  }

  private signToken({ userId, id }: Pick<OpenSession, 'userId' | 'id'>): string {
    return this.jwtService.sign({ sub: userId, sid: id } satisfies AccessTokenClaims);
  }

  private createToken(): string {
    return randomBytes(32).toString('hex');
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  private normalizeOptionalString(value?: string | null): string | null {
    const normalized = value?.trim();
    return normalized ? normalized : null;
  }

  private getAppUrl(): string {
    return process.env.APP_URL || 'http://localhost:5173';
  }

  private getInvitationExpiryDays(): number {
    return Number(process.env.INVITATION_EXPIRES_IN_DAYS || 7);
  }

  private getPasswordResetExpiryMinutes(): number {
    return Number(process.env.PASSWORD_RESET_EXPIRES_IN_MINUTES || 60);
  }

  private ensureFutureDate(date: Date, message: string) {
    if (date.getTime() < Date.now()) {
      throw new ValidationError(message, 'AUTH SERVICE');
    }
  }

  /** The one rule for every password a person chooses. */
  private assertGoodPassword(password: string, email?: string | null): void {
    const problem = passwordProblem(password, email);
    if (problem) throw new ValidationError(problem.message, 'AUTH SERVICE', `password.${problem.code}`);
  }

  /** Why an invitation failed, in words written for the person who sent it. */
  private refusalReason(error: unknown): string {
    if (error instanceof AppError || error instanceof HttpException) return error.message;
    this.logger.error(`An invitation failed: ${errorText(error)}`);
    return 'Something went wrong';
  }

  /**
   * The roles a new account starts with: the ones its invitation names, when
   * they still exist, and otherwise the sign-up default.
   */
  private async signupRoleIds(manager: EntityManager, invited: string[] = []): Promise<string[]> {
    const roleRepository = manager.getRepository(Role);
    if (invited.length > 0) {
      const roles = await roleRepository.find({ where: { id: In(invited) }, select: ['id'] });
      if (roles.length > 0) return roles.map((role) => role.id);
    }
    const defaultRole = await roleRepository.findOne({ where: { name: DEFAULT_SIGNUP_ROLE } });
    if (!defaultRole) {
      throw new InternalServerErrorException('Default user role is not configured');
    }
    return [defaultRole.id];
  }

  private async createUserWithRoles(
    manager: EntityManager,
    {
      email,
      name,
      phoneNumber,
      password,
      roleIds,
      assignedById,
      emailVerified,
    }: {
      email: string;
      name: string;
      phoneNumber?: string | null;
      password: string;
      roleIds: string[];
      assignedById?: string | null;
      /** True when the way the account was made already proves the address. */
      emailVerified: boolean;
    },
  ): Promise<User> {
    const userRepository = manager.getRepository(User);
    const existingUser = await userRepository.findOne({
      where: { email },
    });
    if (existingUser) {
      throw new ConflictError('User already exists', { email }, 'AUTH SERVICE');
    }

    const user = await userRepository.save(
      userRepository.create({
        email,
        name: name.trim(),
        phoneNumber: this.normalizeOptionalString(phoneNumber) ?? undefined,
        password,
        emailVerifiedAt: emailVerified ? new Date() : null,
      }),
    );
    await manager.getRepository(UserRole).save(
      roleIds.map((roleId) => ({ userId: user.id, roleId, assignedById: assignedById ?? null })),
    );
    return user;
  }

  private async openSession(user: User, client: SessionClient): Promise<SignedIn> {
    const session = await this.sessions.open(user.id, client);
    return {
      user: await this.toPublicAuthUser(user),
      accessToken: this.signToken(session),
      refreshToken: session.refreshToken,
    };
  }

  /** The next access token for the browser that holds this refresh token (SEC-6). */
  async refresh(refreshToken: string | undefined, client: SessionClient): Promise<SignedIn> {
    const session = await this.sessions.renew(refreshToken, client);
    const user = session && (await this.userRepository.findOne({ where: { id: session.userId } }));
    if (!user || user.status !== UserStatus.ACTIVE) throw new UnauthorizedException('Unauthorized');
    return {
      user: await this.toPublicAuthUser(user),
      accessToken: this.signToken(session),
      refreshToken: session.refreshToken,
    };
  }

  /** Who the signed-in user is, the roles they hold and what those allow (`GET /auth/me`). */
  async me(userId: string): Promise<AuthResponseUser> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundError('User not found', 'AUTH SERVICE');
    return this.toPublicAuthUser(user);
  }

  private sendWelcomeEmailSafely(to: string, name: string): void {
    void this.emailService.sendWelcomeEmail({ to, name }).catch((error) => {
      this.logger.error(
        `Failed to send a welcome email: ${errorText(error)}`,
      );
    });
  }

  private getInvitationExpiryDate(): Date {
    const expiresInDays = this.getInvitationExpiryDays();
    return new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);
  }

  /** `token` is the link itself; the invitation only holds its hash. */
  private async sendInvitationEmail(invitation: UserInvitation, token: string): Promise<UserInvitation> {
    try {
      await this.emailService.sendInvitationEmail({
        to: invitation.email,
        invitationUrl: `${this.getAppUrl()}/auth/invitation/${token}`,
        expiresInDays: this.getInvitationExpiryDays(),
      });
    } catch (error) {
      await this.userInvitationRepository.save({
        ...invitation,
        status: InvitationStatus.FAILED,
      });
      this.logger.error(`Failed to send invitation ${invitation.id}: ${errorText(error)}`);
      throw new BadGatewayException('The invitation email could not be sent. Try again later.');
    }

    return invitation;
  }

  private async toPublicAuthUser(user: User): Promise<AuthResponseUser> {
    const access = await this.resolver.resolve(user.id);
    // Named one by one, so a new column is not sent by accident.
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      phoneNumber: user.phoneNumber,
      country: user.country,
      gender: user.gender,
      dateOfBirth: user.dateOfBirth,
      status: user.status,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt,
      emailVerified: Boolean(user.emailVerifiedAt),
      mustChangePassword: access?.mustChangePassword ?? false,
      mustSetUpMfa: access?.mustSetUpMfa ?? false,
      mfa: access?.mfa ?? { isOn: false, isRequired: false, dueAt: null },
      roles: access?.roles ?? [],
      permissions: access?.permissions ?? [],
      workspaces: access?.workspaces ?? [],
    };
  }

  private async loadUserForAuth(email: string): Promise<User | null> {
    return this.userRepository
      .createQueryBuilder('user')
      .where('user.email = :email', { email })
      .addSelect('user.password')
      .getOne();
  }

  private async loadUserForAuthById(id: string): Promise<User | null> {
    return this.userRepository
      .createQueryBuilder('user')
      .where('user.id = :id', { id })
      .addSelect('user.password')
      .getOne();
  }

  /** Every refused sign-in gets these words, whatever the reason, so they say nothing about the account. */
  private signInFailed(): ValidationError {
    return new ValidationError('Email or password is incorrect', 'AUTH SERVICE', 'auth.signInFailed');
  }

  async login({
    email,
    password,
    ...client
  }: {
    email: string;
    password: string;
  } & SessionClient): Promise<SignedIn | { challenge: string }> {
    const address = this.normalizeEmail(email);
    const attempt = await this.attempts.begin(address, client.ip);
    const user = await this.loadUserForAuth(address);

    // Always one comparison, so an address without an account takes as long.
    const matches = await comparePasswordsEvenly(password, user?.password || (await this.unusedHash));
    if (attempt.refused || !user?.password || !matches) {
      await this.attempts.failed(attempt);
      throw this.signInFailed();
    }
    // To say "confirm your address first" would tell a stranger who signed up
    // with it that it had no account. The sign-in page says it to everyone.
    if (await this.isUnfinishedSignUp(user)) throw this.signInFailed();

    await this.attempts.succeeded(attempt.id);
    if (user.status !== UserStatus.ACTIVE) {
      throw new ValidationError('Your account is not active yet', 'AUTH SERVICE');
    }
    // The only moment the password itself is at hand.
    if (isWeakHash(user.password)) {
      await this.userRepository.update(
        { id: user.id, password: user.password },
        { password: await hashPassword(password) },
      );
    }
    if (await this.mfa.isOn(user.id)) return { challenge: await this.challengeFor(user.id) };
    return this.openSession(user, client);
  }

  /**
   * Says that the password was right, for the five minutes the code may take.
   * It is no session, and a new password makes it worthless.
   */
  private async challengeFor(userId: string): Promise<string> {
    return this.jwtService.sign(
      { sub: userId, pwd: await this.passwordMark(userId) },
      { audience: CHALLENGE_AUDIENCE, expiresIn: '5m' },
    );
  }

  private async passwordMark(userId: string): Promise<string | null> {
    const user = await this.loadUserForAuthById(userId);
    return user?.status === UserStatus.ACTIVE ? this.hashToken(`${user.password}`).slice(0, 16) : null;
  }

  /** The second step of signing in (SEC-12). */
  async loginWithCode({ challenge, code, ...client }: MfaSignInDto & SessionClient): Promise<SignedIn> {
    let claims: { sub?: string; pwd?: string } = {};
    try {
      claims = this.jwtService.verify(challenge, { audience: CHALLENGE_AUDIENCE });
    } catch {
      // Answered below, like one whose password has changed.
    }
    const user = claims.sub ? await this.loadUserForAuthById(claims.sub) : null;
    if (!user || !claims.pwd || claims.pwd !== (await this.passwordMark(user.id))) {
      throw new ValidationError('That took too long. Sign in again', 'AUTH SERVICE', 'mfa.challengeExpired');
    }
    await this.mfa.assertCode(user.id, code, client.ip);
    return this.openSession(user, client);
  }

  /** An open sign-up whose address nobody has confirmed yet. */
  private async isUnfinishedSignUp(user: User, manager = this.dataSource.manager): Promise<boolean> {
    if (user.emailVerifiedAt) return false;
    return manager.getRepository(EmailVerificationToken).exist({ where: { userId: user.id, isSignUp: true } });
  }

  /**
   * Open sign-up. It answers the same whether or not the address has an
   * account; what happens next is said in an email to that address.
   */
  async register({
    email,
    name,
    phoneNumber,
    password,
  }: {
    email: string;
    name: string;
    phoneNumber?: string | null;
    password: string;
  }): Promise<void> {
    const address = this.normalizeEmail(email);
    this.assertGoodPassword(password, address);
    const hashedPassword = await hashPassword(password);

    const { userId, hasAccount } = await this.dataSource.transaction(async (manager) => {
      // Two sign-ups at once for one address take turns.
      await manager.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [address]);
      const existing = await manager.getRepository(User).findOne({ where: { email: address } });
      if (existing && !(await this.isUnfinishedSignUp(existing, manager))) {
        return { userId: existing.id, hasAccount: true };
      }
      if (existing) {
        // Nobody has proved the address yet, so the latest sign-up counts.
        await manager.getRepository(User).update(existing.id, {
          name: name.trim(),
          phoneNumber: this.normalizeOptionalString(phoneNumber),
          password: hashedPassword,
        });
        return { userId: existing.id, hasAccount: false };
      }
      const user = await this.createUserWithRoles(manager, {
        email: address,
        name,
        phoneNumber,
        password: hashedPassword,
        roleIds: await this.signupRoleIds(manager),
        // Anyone can type any address here, so this one has to be proved.
        emailVerified: false,
      });
      // Marks the sign-up as unfinished until the email job replaces it with a link.
      await manager.getRepository(EmailVerificationToken).insert({
        userId: user.id,
        tokenHash: this.hashToken(this.createToken()),
        isSignUp: true,
        expiresAt: new Date(),
      });
      return { userId: user.id, hasAccount: false };
    });

    // The welcome email follows the confirmation, so signing up with someone
    // else's address sends them one message.
    await this.queue.enqueue(hasAccount ? ACCOUNT_EXISTS_JOB : CONFIRM_EMAIL_JOB, { userId });
  }

  /**
   * Invites someone, optionally with the roles they will start with. The
   * inviter can only hand out roles whose permissions they hold themselves.
   */
  async createInvitation(email: string, createdById?: string, roleIds: string[] = []) {
    const normalizedEmail = this.normalizeEmail(email);
    const invitedRoleIds = [...new Set(roleIds)];
    if (invitedRoleIds.length > 0) {
      if (!createdById) throw new ValidationError('Roles need an inviter', 'AUTH SERVICE');
      const manager = this.dataSource.manager;
      const found = await manager.getRepository(Role).count({ where: { id: In(invitedRoleIds) } });
      if (found !== invitedRoleIds.length) {
        throw new NotFoundError('Role not found', 'AUTH SERVICE');
      }
      const inviter = await this.roleGrants.actorPermissions(createdById, manager);
      if (!inviter.has(PERMISSIONS.ASSIGN_ROLE)) {
        throw new ForbiddenException('You cannot choose the roles of an invitation');
      }
      this.roleGrants.assertCovers(
        inviter,
        await this.roleGrants.permissionsOfRoles(invitedRoleIds, manager),
        'You cannot invite someone into a role that grants permissions you do not hold',
      );
    }
    const existingUser = await this.userService.findUserByEmail(normalizedEmail);
    if (existingUser) {
      throw new ConflictError('User already exists', { email: normalizedEmail }, 'AUTH SERVICE');
    }

    const token = this.createToken();
    const expiresAt = this.getInvitationExpiryDate();

    const existingInvitation = await this.userInvitationRepository.findOne({
      where: { email: normalizedEmail },
    });

    const invitation = existingInvitation
      ? await this.userInvitationRepository.save({
          ...existingInvitation,
          tokenHash: this.hashToken(token),
          expiresAt,
          status: InvitationStatus.PENDING,
          completedAt: null,
          createdById: createdById || existingInvitation.createdById,
          roleIds: invitedRoleIds,
        })
      : await this.userInvitationRepository.save(
          this.userInvitationRepository.create({
            email: normalizedEmail,
            tokenHash: this.hashToken(token),
            expiresAt,
            status: InvitationStatus.PENDING,
            completedAt: null,
            createdById,
            roleIds: invitedRoleIds,
          }),
        );

    return this.sendInvitationEmail(invitation, token);
  }

  /**
   * The Lens invitation behind a place in a workspace. An invitation the team
   * already sent keeps its roles and its inviter: a workspace owner adds a
   * place to it and changes nothing else.
   */
  async inviteToWorkspace(email: string, invitedById: string): Promise<void> {
    const pending = await this.userInvitationRepository.findOne({
      where: { email: this.normalizeEmail(email), status: InvitationStatus.PENDING },
    });
    if (!pending) {
      await this.createInvitation(email, invitedById);
      return;
    }
    // The link sent before cannot be sent again, since only its hash is kept: this one replaces it.
    const token = this.createToken();
    await this.sendInvitationEmail(
      await this.userInvitationRepository.save({
        ...pending,
        tokenHash: this.hashToken(token),
        expiresAt: this.getInvitationExpiryDate(),
      }),
      token,
    );
  }

  async requestInvitation({
    name,
    email,
    phoneNumber,
  }: {
    name: string;
    email: string;
    phoneNumber?: string | null;
  }): Promise<void> {
    const normalizedEmail = this.normalizeEmail(email);
    const normalizedName = name.trim();
    const normalizedPhoneNumber = this.normalizeOptionalString(phoneNumber);

    const existingUser = await this.userService.findUserByEmail(normalizedEmail);
    if (existingUser) {
      return;
    }

    const existingInvitation = await this.userInvitationRepository.findOne({
      where: { email: normalizedEmail },
    });

    if (!existingInvitation) {
      await this.userInvitationRepository.save(
        this.userInvitationRepository.create({
          name: normalizedName,
          email: normalizedEmail,
          phoneNumber: normalizedPhoneNumber,
          tokenHash: null,
          expiresAt: null,
          status: InvitationStatus.REQUESTED,
          completedAt: null,
        }),
      );
      return;
    }

    if (existingInvitation.status === InvitationStatus.REVOKED) {
      await this.userInvitationRepository.save({
        ...existingInvitation,
        name: normalizedName,
        phoneNumber: normalizedPhoneNumber,
        tokenHash: null,
        expiresAt: null,
        status: InvitationStatus.REQUESTED,
        completedAt: null,
      });
    }
  }

  async createBulkInvitations(
    emails: string[],
    createdById?: string,
  ): Promise<{ succeeded: string[]; failed: { email: string; reason: string }[] }> {
    const succeeded: string[] = [];
    const failed: { email: string; reason: string }[] = [];

    for (const email of emails) {
      try {
        await this.createInvitation(email, createdById);
        succeeded.push(email);
      } catch (error) {
        failed.push({ email, reason: this.refusalReason(error) });
      }
    }

    return { succeeded, failed };
  }

  async listInvitations({
    page,
    size,
    status,
  }: {
    page: number;
    size: number;
    status?: InvitationStatus;
  }): Promise<Pagination> {
    const { take, skip } = getPagination({ size, page });
    const where = status ? { status } : {};
    const data = await this.userInvitationRepository.findAndCount({
      select: [
        'id',
        'name',
        'email',
        'phoneNumber',
        'expiresAt',
        'status',
        'completedAt',
        'createdAt',
        'updatedAt',
        'createdById',
      ],
      where,
      order: { createdAt: 'DESC' },
      take,
      skip,
    });
    return getPagingData({ data, size, page });
  }

  async revokeInvitation(id: string): Promise<UserInvitation> {
    const invitation = await this.userInvitationRepository.findOne({ where: { id } });
    if (!invitation) throw new NotFoundError('Invitation not found', 'AUTH SERVICE');
    if (![InvitationStatus.PENDING, InvitationStatus.REQUESTED].includes(invitation.status)) {
      throw new ValidationError(
        'Only pending or requested invitations can be revoked',
        'AUTH SERVICE',
      );
    }
    invitation.status = InvitationStatus.REVOKED;
    invitation.tokenHash = null;
    invitation.expiresAt = null;
    return this.userInvitationRepository.save(invitation);
  }

  async approveInvitation(id: string, createdById?: string): Promise<UserInvitation> {
    const invitation = await this.userInvitationRepository.findOne({ where: { id } });
    if (!invitation) throw new NotFoundError('Invitation not found', 'AUTH SERVICE');

    if (invitation.status !== InvitationStatus.REQUESTED) {
      throw new ValidationError(
        'Only requested invitations can be approved',
        'AUTH SERVICE',
      );
    }

    const existingUser = await this.userService.findUserByEmail(invitation.email);
    if (existingUser) {
      throw new ConflictError('User already exists', { email: invitation.email }, 'AUTH SERVICE');
    }

    const token = this.createToken();
    const approvedInvitation = await this.userInvitationRepository.save({
      ...invitation,
      tokenHash: this.hashToken(token),
      expiresAt: this.getInvitationExpiryDate(),
      status: InvitationStatus.PENDING,
      completedAt: null,
      createdById: createdById || invitation.createdById,
    });

    return this.sendInvitationEmail(approvedInvitation, token);
  }

  async getInvitationByToken(token: string): Promise<UserInvitation> {
    const invitation = await this.userInvitationRepository.findOne({ where: { tokenHash: this.hashToken(token) } });

    if (!invitation) {
      throw new NotFoundError('Invitation not found', 'AUTH SERVICE');
    }

    if (!invitation.expiresAt) {
      throw new ValidationError('Invitation has expired', 'AUTH SERVICE');
    }

    this.ensureFutureDate(invitation.expiresAt, 'Invitation has expired');

    if (invitation.status !== InvitationStatus.PENDING) {
      throw new ValidationError('This invitation is no longer valid', 'AUTH SERVICE');
    }

    return invitation;
  }

  async completeInvitation({
    token,
    name,
    phoneNumber,
    password,
    ...client
  }: {
    token: string;
    name: string;
    phoneNumber?: string | null;
    password: string;
  } & SessionClient): Promise<SignedIn> {
    this.assertGoodPassword(password, (await this.getInvitationByToken(token)).email);
    const hashedPassword = await hashPassword(password);
    const { user, joined } = await this.dataSource.transaction(async (manager) => {
      const invitationRepository = manager.getRepository(UserInvitation);
      const invitation = await invitationRepository.findOne({
        where: { tokenHash: this.hashToken(token) },
        lock: { mode: 'pessimistic_write' },
      });

      if (!invitation) {
        throw new NotFoundError('Invitation not found', 'AUTH SERVICE');
      }
      if (!invitation.expiresAt) {
        throw new ValidationError('Invitation has expired', 'AUTH SERVICE');
      }
      this.ensureFutureDate(invitation.expiresAt, 'Invitation has expired');
      if (invitation.status !== InvitationStatus.PENDING) {
        throw new ValidationError('This invitation is no longer valid', 'AUTH SERVICE');
      }

      const roleIds = await this.signupRoleIds(manager, invitation.roleIds ?? []);
      const createdUser = await this.createUserWithRoles(manager, {
        email: invitation.email,
        name,
        phoneNumber,
        password: hashedPassword,
        roleIds,
        assignedById: invitation.createdById,
        // The invitation link reached this address, which proves it.
        emailVerified: true,
      });

      invitation.status = InvitationStatus.COMPLETED;
      invitation.completedAt = new Date();
      invitation.tokenHash = null;
      await invitationRepository.save(invitation);
      await this.workspaceMembership.joinInvited(createdUser.id, manager);
      const joined = {
        actorId: (invitation.createdById ?? null) as UUID | null,
        subjectId: createdUser.id,
        given: await this.roleGrants.permissionsOfRoles(roleIds as UUID[], manager),
        details: { added: roleIds, removed: [] },
      };
      return { user: createdUser, joined };
    });
    await this.roleGrants.recordChange(joined);

    this.sendWelcomeEmailSafely(user.email!, user.name);

    return this.openSession(user, client);
  }

  /**
   * Replaces the user's own password, and lifts the block a given one carries.
   * Every session ends, and the browser that asked gets a new one.
   */
  async changePassword(
    userId: string,
    { currentPassword, newPassword }: ChangePasswordDto,
    client: SessionClient,
  ): Promise<SignedIn> {
    const user = await this.loadUserForAuthById(userId);
    if (!user?.password) throw new NotFoundError('User not found', 'AUTH SERVICE');
    if (!(await comparePasswords(currentPassword, user.password))) {
      throw new ValidationError('Current password is incorrect', 'AUTH SERVICE');
    }
    if (currentPassword === newPassword) {
      throw new ValidationError('Choose a password you are not using now', 'AUTH SERVICE');
    }
    this.assertGoodPassword(newPassword, user.email);

    const password = await hashPassword(newPassword);
    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(User).update(user.id, { password, mustChangePassword: false });
      await this.sessions.endAll(user.id, SessionEndReason.PASSWORD_CHANGED, { manager });
    });
    await this.notices.send(user.email, 'PASSWORD_CHANGED', client.userAgent);
    return this.openSession(user, client);
  }

  async updateProfile(
    { id: userId, sessionId }: Pick<AuthUser, 'id' | 'sessionId'>,
    dto: UpdateProfileDto,
    { userAgent }: SessionClient,
  ): Promise<{ user: AuthResponseUser }> {
    const user = await this.loadUserForAuthById(userId);
    if (!user || !user.password) {
      throw new NotFoundError('User not found', 'AUTH SERVICE');
    }

    const normalizedEmail = dto.email
      ? this.normalizeEmail(dto.email)
      : user.email;
    const emailChanged = Boolean(
      normalizedEmail && normalizedEmail !== user.email,
    );

    let previousEmail: string | null | undefined;
    if (emailChanged) {
      if (!dto.currentPassword) {
        throw new ValidationError(
          'Current password is required to change your email',
          'AUTH SERVICE',
        );
      }
      const passwordMatches = await comparePasswords(
        dto.currentPassword,
        user.password,
      );
      if (!passwordMatches) {
        throw new ValidationError('Current password is incorrect', 'AUTH SERVICE');
      }

      const emailOwner = await this.userRepository.findOne({
        where: { email: normalizedEmail },
      });
      if (emailOwner && emailOwner.id !== user.id) {
        throw new ConflictError(
          'Email is already in use',
          { email: normalizedEmail },
          'AUTH SERVICE',
        );
      }
      // An address nobody confirmed may belong to a stranger, who has nothing to be told.
      if (user.emailVerifiedAt) previousEmail = user.email;
      user.email = normalizedEmail;
      // The new address is unproved, and a link sent to the old one must not prove it.
      user.emailVerifiedAt = null;
      await this.emailVerificationRepository.delete({ userId: user.id });
    }

    if (dto.name !== undefined) {
      const normalizedName = dto.name.trim();
      if (!normalizedName) {
        throw new ValidationError('Name is required', 'AUTH SERVICE');
      }
      user.name = normalizedName;
    }
    if (dto.phoneNumber !== undefined) {
      // `null` clears the number; TypeORM skips `undefined` columns on save.
      user.phoneNumber = this.normalizeOptionalString(dto.phoneNumber);
    }
    if (dto.country !== undefined) {
      user.country = this.normalizeOptionalString(dto.country) ?? undefined;
    }

    await this.userRepository.save(user);
    if (emailChanged) {
      await this.sessions.endAll(user.id, SessionEndReason.EMAIL_CHANGED, { except: sessionId });
      await this.notices.send(previousEmail, 'EMAIL_CHANGED', userAgent);
      void this.sendEmailVerification(user).catch((error) => {
        this.logger.warn(
          `Failed to send the email confirmation link to user ${user.id}: ${errorText(error)}`,
        );
      });
    }
    const refreshedUser = await this.loadUserForAuthById(user.id);
    if (!refreshedUser) {
      throw new NotFoundError('User not found', 'AUTH SERVICE');
    }
    this.resolver.invalidateUser(user.id);
    return { user: await this.toPublicAuthUser(refreshedUser) };
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private getEmailVerificationExpiryHours(): number {
    return Number(process.env.EMAIL_VERIFICATION_EXPIRES_IN_HOURS || 48);
  }

  /** Makes a fresh confirmation link for the user, replacing any earlier one, and emails it. */
  private async sendEmailVerification(
    user: Pick<User, 'id' | 'email' | 'name'>,
  ): Promise<void> {
    if (!user.email) return;
    const token = this.createToken();
    const expiresInHours = this.getEmailVerificationExpiryHours();
    const existing = await this.emailVerificationRepository.findOne({ where: { userId: user.id } });
    await this.emailVerificationRepository.save(
      this.emailVerificationRepository.create({
        ...(existing ?? {}),
        userId: user.id,
        tokenHash: this.hashToken(token),
        isSignUp: existing?.isSignUp ?? false,
        expiresAt: new Date(Date.now() + expiresInHours * 60 * 60 * 1000),
      }),
    );
    await this.emailService.sendEmailVerificationEmail({
      to: user.email,
      name: user.name,
      verifyUrl: `${this.getAppUrl()}/auth/verify-email/${token}`,
      expiresInHours,
    });
  }

  /** Sends the confirmation link again. At most one a minute per user. */
  async resendEmailVerification(userId: string): Promise<void> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundError('User not found', 'AUTH SERVICE');
    if (user.emailVerifiedAt) {
      throw new ValidationError('Your email is already confirmed', 'AUTH SERVICE');
    }
    const existing = await this.emailVerificationRepository.findOne({ where: { userId } });
    if (existing && Date.now() - new Date(existing.updatedAt).getTime() < 60_000) {
      throw new ValidationError(
        'A link was sent a moment ago. Check your inbox, or try again in a minute',
        'AUTH SERVICE',
      );
    }
    await this.sendEmailVerification(user);
  }

  /** The user has shown the address is theirs. */
  private async confirmAddress(userId: string, manager: EntityManager): Promise<void> {
    await manager
      .getRepository(User)
      .update({ id: userId, emailVerifiedAt: IsNull() }, { emailVerifiedAt: new Date() });
    await manager.getRepository(EmailVerificationToken).delete({ userId });
    await this.workspaceMembership.joinInvited(userId, manager);
  }

  /** Once that is stored: what they may do is read afresh, and failed sign-ins are forgotten. */
  private async afterAddressProved(userId: string): Promise<void> {
    this.resolver.invalidateUser(userId);
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (user?.email) await this.attempts.clear(user.email);
  }

  /** Confirms the address the link was sent to. The link works once. */
  async verifyEmail(token: string): Promise<void> {
    const record = await this.emailVerificationRepository.findOne({
      where: { tokenHash: this.hashToken(token) },
    });
    if (!record) {
      throw new NotFoundError('This confirmation link is not valid or was already used', 'AUTH SERVICE');
    }
    this.ensureFutureDate(record.expiresAt, 'This confirmation link has expired. Ask for a new one');
    await this.dataSource.transaction((manager) => this.confirmAddress(record.userId, manager));
    await this.afterAddressProved(record.userId);
    if (record.isSignUp) {
      const user = await this.userRepository.findOne({ where: { id: record.userId } });
      if (user?.email) this.sendWelcomeEmailSafely(user.email, user.name);
    }
  }

  /**
   * The job looks the address up, not the request, so the answer takes as long
   * with an account as without.
   */
  async requestPasswordReset(email: string): Promise<void> {
    await this.queue.enqueue(PASSWORD_RESET_JOB, { email: this.normalizeEmail(email) });
  }

  private async sendPasswordReset(email: string): Promise<void> {
    const user = await this.userRepository.findOne({ where: { email } });
    if (!user) return;

    const expiresInMinutes = this.getPasswordResetExpiryMinutes();
    const token = this.createToken();
    const existing = await this.passwordResetRepository.findOne({ where: { userId: user.id } });
    await this.passwordResetRepository.save(
      this.passwordResetRepository.create({
        ...(existing ?? {}),
        userId: user.id,
        tokenHash: this.hashToken(token),
        expiresAt: new Date(Date.now() + expiresInMinutes * 60 * 1000),
      }),
    );
    await this.emailService.sendPasswordResetEmail({
      to: email,
      resetUrl: `${this.getAppUrl()}/auth/reset-password/${token}`,
      expiresInMinutes,
    });
  }

  async getPasswordResetByToken(token: string): Promise<PasswordResetToken> {
    const passwordReset = await this.passwordResetRepository.findOne({ where: { tokenHash: this.hashToken(token) } });

    if (!passwordReset) {
      throw new NotFoundError('Password reset request not found', 'AUTH SERVICE');
    }

    this.ensureFutureDate(passwordReset.expiresAt, 'Password reset link has expired');
    return passwordReset;
  }

  async confirmPasswordReset({
    token,
    password,
    userAgent,
  }: {
    token: string;
    password: string;
  } & SessionClient): Promise<void> {
    const { userId: ownerId } = await this.getPasswordResetByToken(token);
    const email = (await this.userRepository.findOne({ where: { id: ownerId } }))?.email;
    this.assertGoodPassword(password, email);
    const hashedPassword = await hashPassword(password);
    const userId = await this.dataSource.transaction(async (manager) => {
      // Locked, so of two requests with one link the second finds it gone.
      const reset = await manager.getRepository(PasswordResetToken).findOne({
        where: { tokenHash: this.hashToken(token) },
        lock: { mode: 'pessimistic_write' },
      });
      if (!reset) throw new NotFoundError('Password reset request not found', 'AUTH SERVICE');
      this.ensureFutureDate(reset.expiresAt, 'Password reset link has expired');

      await manager.getRepository(PasswordResetToken).delete({ userId: reset.userId });
      await manager
        .getRepository(User)
        .update(reset.userId, { password: hashedPassword, mustChangePassword: false });
      // The link reached the address, which proves it as well as a confirmation does.
      await this.confirmAddress(reset.userId, manager);
      await this.sessions.endAll(reset.userId, SessionEndReason.PASSWORD_RESET, { manager });
      return reset.userId;
    });
    await this.afterAddressProved(userId);
    await this.notices.send(email, 'PASSWORD_CHANGED', userAgent);
  }
}
