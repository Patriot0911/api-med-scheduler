import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LessonModule } from 'src/modules/lesson/lesson.module';
import { SemesterModule } from 'src/modules/semester/semester.module';
import { LessonEntity } from 'src/modules/lesson/entities/lesson.entity';
import { StudentGroupEntity } from 'src/modules/student-groups/entities/student-group.entity';
import { TeacherEntity } from 'src/modules/users/entities/teacher.entity';
import { StudentEntity } from 'src/modules/users/entities/student.entity';
import { DepartmentEntity } from 'src/modules/departments/entities/department.entity';
import { MeetingEntity } from 'src/modules/meetings/entities/meeting.entity';
import { MeetingAccessModule } from 'src/modules/meetings/meeting-access.module';
import { StatsController } from './controllers/stats.controller';
import { StatsService } from './services/stats.service';
import { StatsMapper } from './mappers/stats.mapper';

@Module({
  imports: [
    LessonModule,
    SemesterModule,
    MeetingAccessModule,
    TypeOrmModule.forFeature([
      LessonEntity,
      StudentGroupEntity,
      TeacherEntity,
      StudentEntity,
      DepartmentEntity,
      MeetingEntity,
    ]),
  ],
  controllers: [StatsController,],
  providers: [StatsService, StatsMapper,],
})
export class StatsModule {}
