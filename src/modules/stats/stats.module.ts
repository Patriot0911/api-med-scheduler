import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LessonModule } from 'src/modules/lesson/lesson.module';
import { SemesterModule } from 'src/modules/semester/semester.module';
import { LessonEntity } from 'src/modules/lesson/entities/lesson.entity';
import { StudentGroupEntity } from 'src/modules/student-groups/entities/student-group.entity';
import { TeacherEntity } from 'src/modules/users/entities/teacher.entity';
import { StudentEntity } from 'src/modules/users/entities/student.entity';
import { DepartmentEntity } from 'src/modules/departments/entities/department.entity';
import { StatsController } from './controllers/stats.controller';
import { StatsService } from './services/stats.service';
import { StatsMapper } from './mappers/stats.mapper';

@Module({
  imports: [
    LessonModule,
    SemesterModule,
    TypeOrmModule.forFeature([
      LessonEntity,
      StudentGroupEntity,
      TeacherEntity,
      StudentEntity,
      DepartmentEntity,
    ]),
  ],
  controllers: [StatsController,],
  providers: [StatsService, StatsMapper,],
})
export class StatsModule {}
