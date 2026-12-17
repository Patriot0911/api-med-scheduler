import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LessonEntity } from './entities/lesson.entity';
import { LessonsGroupEntity } from './entities/lessons-group.entity';
import { LessonsGroupsService } from './services/lessons-groups.service';
import { LessonsService } from './services/lessons.service';
import { LessonsController } from './controllers/lessons.controller';
import { LessonsGroupsController } from './controllers/lessons-groups.controller';
import { AdminLessonsController } from './controllers/admin-lessons.controller';
import { AdminLessonsGroupsController } from './controllers/admin-lessons-groups.controller';
import { LessonGroupsMapper } from './mappers/lesson-groups.mapper';
import { LessonDepartmentEntity } from './entities/lesson-department.entity';
import { LessonsMapper } from './mappers/lessons.mapper';
import { StudentGroupLessonEntity } from './entities/student-group-lesson.entity';
import { TeacherLessonEntity } from './entities/teacher-lesson.entity';
import { TeacherEntity } from '../users/entities/teacher.entity';
import { LessonAccessService } from './services/lesson-access.service';
import { MyLessonsService } from './services/my-lessons.service';
import { StudentEntity } from '../users/entities/student.entity';
import { DepartmentEntity } from '../departments/entities/department.entity';
import { ManagedLessonsService } from './services/managed-lessons.service';
import { ManagedLessonGroupsService } from './services/managed-lesson-groups.service';
import { SemesterModule } from '../semester/semester.module';
import { LessonTypeEntity } from '../lesson-types/entities/lesson-type.entity';
import { DisciplineEntity } from '../disciplines/entities/discipline.entity';
import { DisciplineAccessModule } from '../disciplines/discipline-access.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      LessonEntity,
      LessonsGroupEntity,
      StudentGroupLessonEntity,
      TeacherLessonEntity,
      LessonDepartmentEntity,
      TeacherEntity,
      StudentEntity,
      DepartmentEntity,
      LessonTypeEntity,
      DisciplineEntity,
    ]),
    SemesterModule,
    DisciplineAccessModule,
  ],
  controllers: [
    LessonsController,
    LessonsGroupsController,
    AdminLessonsController,
    AdminLessonsGroupsController,
  ],
  providers: [
    LessonsGroupsService,
    LessonGroupsMapper,
    LessonsService,
    LessonsMapper,
    LessonAccessService,
    MyLessonsService,
    ManagedLessonsService,
    ManagedLessonGroupsService,
  ],
  exports: [
    LessonsService,
    LessonsGroupsService,
    LessonAccessService,
  ],
})
export class LessonModule {}
