import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MeetingEntity } from './entities/meeting.entity';
import { MeetingDepartmentEntity } from './entities/meeting-department.entity';
import { MeetingTeacherEntity } from './entities/meeting-teacher.entity';
import { MeetingMaterialEntity } from './entities/meeting-material.entity';
import { DepartmentEntity } from '../departments/entities/department.entity';
import { TeacherEntity } from '../users/entities/teacher.entity';
import { DisciplineMaterialEntity } from '../disciplines/entities/discipline-material.entity';
import { LessonModule } from '../lesson/lesson.module';
import { DisciplineAccessModule } from '../disciplines/discipline-access.module';
import { MeetingAccessModule } from './meeting-access.module';
import { MeetingsController } from './controllers/meetings.controller';
import { AdminMeetingsController } from './controllers/admin-meetings.controller';
import { MeetingsService } from './services/meetings.service';
import { ManagedMeetingsService } from './services/managed-meetings.service';
import { MeetingsMapper } from './mappers/meetings.mapper';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MeetingEntity,
      MeetingDepartmentEntity,
      MeetingTeacherEntity,
      MeetingMaterialEntity,
      DepartmentEntity,
      TeacherEntity,
      DisciplineMaterialEntity,
    ]),
    // the lesson actor (@LessonActor() resolves it through LessonAccessService)
    LessonModule,
    DisciplineAccessModule,
    MeetingAccessModule,
  ],
  controllers: [
    MeetingsController,
    AdminMeetingsController,
  ],
  providers: [
    MeetingsService,
    ManagedMeetingsService,
    MeetingsMapper,
  ],
})
export class MeetingsModule {}
