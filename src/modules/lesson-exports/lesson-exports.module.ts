import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule } from '@nestjs/throttler';
import { LessonModule } from 'src/modules/lesson/lesson.module';
import { TeacherLessonEntity } from 'src/modules/lesson/entities/teacher-lesson.entity';
import { StudentGroupLessonEntity } from 'src/modules/lesson/entities/student-group-lesson.entity';
import { LessonDepartmentEntity } from 'src/modules/lesson/entities/lesson-department.entity';
import { LessonsGroupEntity } from 'src/modules/lesson/entities/lessons-group.entity';
import { LessonExportsController } from './controllers/lesson-exports.controller';
import { AdminLessonExportsController } from './controllers/admin-lesson-exports.controller';
import { LessonExportsService } from './services/lesson-exports.service';
import { ExportSlotsService } from './services/export-slots.service';
import { LessonsExportDataService } from './services/lessons-export-data.service';
import { LessonsListRendererService } from './services/lessons-list-renderer.service';
import { UserThrottlerGuard } from './guards/user-throttler.guard';
import { EXPORT_THROTTLE_LIMIT, EXPORT_THROTTLE_TTL_MS } from './lesson-exports.constants';

@Module({
  imports: [
    LessonModule,
    TypeOrmModule.forFeature([
      TeacherLessonEntity,
      StudentGroupLessonEntity,
      LessonDepartmentEntity,
      LessonsGroupEntity,
    ]),
    // applied only where UserThrottlerGuard is used, not globally
    ThrottlerModule.forRoot([{ name: 'lesson-exports', ttl: EXPORT_THROTTLE_TTL_MS, limit: EXPORT_THROTTLE_LIMIT, },]),
  ],
  controllers: [LessonExportsController, AdminLessonExportsController,],
  providers: [
    LessonExportsService,
    ExportSlotsService,
    LessonsExportDataService,
    LessonsListRendererService,
    UserThrottlerGuard,
  ],
})
export class LessonExportsModule {}
