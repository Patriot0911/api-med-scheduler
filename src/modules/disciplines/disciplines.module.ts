import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DisciplineEntity } from './entities/discipline.entity';
import { DisciplineTeacherEntity } from './entities/discipline-teacher.entity';
import { DisciplineMaterialEntity } from './entities/discipline-material.entity';
import { LessonEntity } from '../lesson/entities/lesson.entity';
import { TeacherEntity } from '../users/entities/teacher.entity';
import { LessonModule } from '../lesson/lesson.module';
import { DisciplineAccessModule } from './discipline-access.module';
import { MeetingAccessModule } from '../meetings/meeting-access.module';
import { MeetingMaterialEntity } from '../meetings/entities/meeting-material.entity';
import { DisciplinesController } from './controllers/disciplines.controller';
import { AdminDisciplinesController } from './controllers/admin-disciplines.controller';
import { DisciplineMaterialsController } from './controllers/discipline-materials.controller';
import { AdminDisciplineMaterialsController } from './controllers/admin-discipline-materials.controller';
import { DisciplinesService } from './services/disciplines.service';
import { ManagedDisciplinesService } from './services/managed-disciplines.service';
import { DisciplineMaterialsService } from './services/discipline-materials.service';
import { ManagedDisciplineMaterialsService } from './services/managed-discipline-materials.service';
import { DisciplinesMapper } from './mappers/disciplines.mapper';

@Module({
  imports: [
    TypeOrmModule.forFeature([DisciplineEntity, DisciplineTeacherEntity, DisciplineMaterialEntity, LessonEntity, TeacherEntity, MeetingMaterialEntity,]),
    // the lesson actor (@LessonActor() resolves it through LessonAccessService)
    LessonModule,
    DisciplineAccessModule,
    // approvedAt of materials: whether the actor sees the meeting
    MeetingAccessModule,
  ],
  controllers: [
    DisciplinesController,
    AdminDisciplinesController,
    DisciplineMaterialsController,
    AdminDisciplineMaterialsController,
  ],
  providers: [
    DisciplinesService,
    ManagedDisciplinesService,
    DisciplineMaterialsService,
    ManagedDisciplineMaterialsService,
    DisciplinesMapper,
  ],
  exports: [DisciplinesService,],
})
export class DisciplinesModule {}
