import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LessonModule } from 'src/modules/lesson/lesson.module';
import { TeacherLessonEntity } from 'src/modules/lesson/entities/teacher-lesson.entity';
import { StudentGroupLessonEntity } from 'src/modules/lesson/entities/student-group-lesson.entity';
import { LessonDepartmentEntity } from 'src/modules/lesson/entities/lesson-department.entity';
import { LessonsGroupEntity } from 'src/modules/lesson/entities/lessons-group.entity';
import { LessonTypeEntity } from 'src/modules/lesson-types/entities/lesson-type.entity';
import { DisciplineEntity } from 'src/modules/disciplines/entities/discipline.entity';
import { LessonExportsController } from './controllers/lesson-exports.controller';
import { AdminLessonExportsController } from './controllers/admin-lesson-exports.controller';
import { LessonExportsService } from './services/lesson-exports.service';
import { ExportSlotsService } from './services/export-slots.service';
import { LessonsExportDataService } from './services/lessons-export-data.service';
import { LessonsListRendererService } from './services/lessons-list-renderer.service';
import { UserThrottlerGuard } from './guards/user-throttler.guard';

@Module({
  imports: [
    LessonModule,
    TypeOrmModule.forFeature([
      TeacherLessonEntity,
      StudentGroupLessonEntity,
      LessonDepartmentEntity,
      LessonsGroupEntity,
      LessonTypeEntity,
      DisciplineEntity,
    ]),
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
