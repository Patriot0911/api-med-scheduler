import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { appConfig, authConfig, cacheConfig, dbConfig, exportsConfig, featuresConfig, scheduleConfig } from './config';
import { StudentGroupsModule } from './modules/student-groups/student-groups.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule } from '@nestjs/throttler';
import { UsersModule } from './modules/users/users.module';
import { AuthModule } from './modules/auth/auth.module';
import { RolesModule } from './modules/roles/roles.module';
import { DictionariesModule } from './modules/dictionaries/dictionaries.module';
import { SemesterModule } from './modules/semester/semester.module';
import { LessonModule } from './modules/lesson/lesson.module';
import { DepartmentsModule } from './modules/departments/departments.module';
import { LessonTypesModule } from './modules/lesson-types/lesson-types.module';
import { DisciplinesModule } from './modules/disciplines/disciplines.module';
import { MeetingsModule } from './modules/meetings/meetings.module';
import { MaterialsModule } from './modules/materials/materials.module';
import { HealthModule } from './modules/health/health.module';
import { LessonExportsModule } from './modules/lesson-exports/lesson-exports.module';
import { StatsModule } from './modules/stats/stats.module';
import { CacheModule } from './shared/cache/cache.module';
import { EXPORT_THROTTLE_LIMIT, EXPORT_THROTTLE_TTL_MS, EXPORT_THROTTLER_NAME } from './modules/lesson-exports/lesson-exports.constants';
import {
  PASSWORD_RESET_THROTTLE_LIMIT,
  PASSWORD_RESET_THROTTLE_TTL_MS,
  PASSWORD_RESET_THROTTLER_NAME,
} from './modules/auth/auth.constants';

@Module({
  imports: [
    AuthModule,
    RolesModule,
    UsersModule,
    LessonModule,
    LessonExportsModule,
    SemesterModule,
    StudentGroupsModule,
    DepartmentsModule,
    LessonTypesModule,
    DisciplinesModule,
    MeetingsModule,
    MaterialsModule,
    DictionariesModule,
    HealthModule,
    StatsModule,
    CacheModule,
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig, dbConfig, authConfig, featuresConfig, exportsConfig, scheduleConfig, cacheConfig,],
    }),
    // not global (no APP_GUARD): each throttler guard applies only its own named throttler
    ThrottlerModule.forRoot([
      { name: EXPORT_THROTTLER_NAME, ttl: EXPORT_THROTTLE_TTL_MS, limit: EXPORT_THROTTLE_LIMIT, },
      { name: PASSWORD_RESET_THROTTLER_NAME, ttl: PASSWORD_RESET_THROTTLE_TTL_MS, limit: PASSWORD_RESET_THROTTLE_LIMIT, },
    ]),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule,],
      inject: [ConfigService,],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.get('database.host'),
        port: config.get('database.port'),
        username: config.get('database.username'),
        password: config.get('database.password'),
        database: config.get('database.database'),

        autoLoadEntities: true,
        synchronize: config.get('app.env') !== 'production',

        migrations: ['dist/database/migrations/*.js',],
        migrationsRun: config.get<boolean>('database.migrationsRun'),
      }),
    }),
  ],
  providers: [],
})
export class AppModule {}
