import { WorkspacesModule } from './modules/workspaces/workspaces.module';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { TOKEN_AUDIENCE, TOKEN_ISSUER } from './constants/token.constants';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { LabelsModule } from './modules/labels/labels.module';
import { ReleasesModule } from './modules/releases/releases.module';
import { LyricsModule } from './modules/lyrics/lyrics.module';
import { RolesModule } from './modules/roles/roles.module';
import { StaticReleaseNavigationModule } from './modules/static-release-navigation/static-release-navigation.module';
import { ReleaseNavigationFlowsModule } from './modules/release-navigation-flows/release-navigation-flows.module';
import { ContributorsModule } from './modules/contributors/contributors.module';
import { TracksModule } from './modules/tracks/tracks.module';
import { TrackContributorsModule } from './modules/track-contributors/track-contributors.module';
import { ReleaseContributorsModule } from './modules/release-contributors/release-contributors.module';
import { GenresModule } from './modules/genres/genres.module';
import { StoresModule } from './modules/stores/stores.module';
import { ReleaseLabelsModule } from './modules/release-labels/release-labels.module';
import { DealsModule } from './modules/deals/deals.module';
import { TrackRightsControllersModule } from './modules/track-rights-controllers/track-rights-controllers.module';
import { ReleaseTerritoryDetailsModule } from './modules/release-territory-details/release-territory-details.module';
import { RelatedReleasesModule } from './modules/related-releases/related-releases.module';
import { DdexModule } from './modules/ddex/ddex.module';
import { IdentifiersModule } from './modules/identifiers/identifiers.module';
import { QueueModule } from './modules/queue/queue.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { CatalogAccessModule } from './modules/catalog-access/catalog-access.module';
import { envValidationOptions, envValidationSchema } from './config/env.validation';
import { AccessModule } from './modules/access/access.module';
import { AuditModule } from './modules/audit/audit.module';
import { SecurityModule } from './modules/security/security.module';
import { AccountModule } from './modules/account/account.module';
import { PayoutsModule } from './modules/payouts/payouts.module';
import { SplitsModule } from './modules/splits/splits.module';
import { ReportsModule } from './modules/reports/reports.module';
import { RateLimitModule } from './modules/rate-limit/rate-limit.module';
import { HealthModule } from './modules/health/health.module';
import { migratesOnBoot, resolveDbSsl } from './helpers/database.helper';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: envValidationSchema,
      validationOptions: envValidationOptions,
    }),
    JwtModule.register({
      global: true,
      secret: process.env.JWT_SECRET,
      signOptions: { algorithm: 'HS256', expiresIn: '15m', issuer: TOKEN_ISSUER, audience: TOKEN_AUDIENCE },
      verifyOptions: { algorithms: ['HS256'], issuer: TOKEN_ISSUER, audience: TOKEN_AUDIENCE },
    }),
    TypeOrmModule.forRoot({
      type: 'postgres',
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT),
      username: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      // Schema changes go through migrations (OPS-1); pending ones run at boot
      // until a deploy step does that (SEC-21).
      synchronize: false,
      migrationsRun: migratesOnBoot(),
      autoLoadEntities: true,
      entities: [`${__dirname}/**/entities/*.{ts,js}`],
      migrations: [`${__dirname}/**/migrations/*.{ts,js}`],
      ssl: resolveDbSsl(),
    }),
    RateLimitModule,
    HealthModule,
    AccessModule,
    AuditModule,
    SecurityModule,
    NotificationsModule,
    AuthModule,
    CatalogAccessModule,
    UsersModule,
    LabelsModule,
    WorkspacesModule,
    ReleasesModule,
    ReportsModule,
    SplitsModule,
    PayoutsModule,
    AccountModule,
    LyricsModule,
    RolesModule,
    StaticReleaseNavigationModule,
    ReleaseNavigationFlowsModule,
    ContributorsModule,
    TracksModule,
    TrackContributorsModule,
    ReleaseContributorsModule,
    GenresModule,
    StoresModule,
    ReleaseLabelsModule,
    DealsModule,
    TrackRightsControllersModule,
    ReleaseTerritoryDetailsModule,
    RelatedReleasesModule,
    DdexModule,
    DashboardModule,
    QueueModule,
    IdentifiersModule,
  ],
})
export class AppModule {}
