import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DisciplineEntity } from './entities/discipline.entity';
import { DisciplineTeacherEntity } from './entities/discipline-teacher.entity';
import { LessonEntity } from '../lesson/entities/lesson.entity';
import { TeacherEntity } from '../users/entities/teacher.entity';
import { MaterialDisciplineEntity } from '../materials/entities/material-discipline.entity';
import { LessonModule } from '../lesson/lesson.module';
import { DisciplineAccessModule } from './discipline-access.module';
import { DisciplinesController } from './controllers/disciplines.controller';
import { AdminDisciplinesController } from './controllers/admin-disciplines.controller';
import { DisciplinesService } from './services/disciplines.service';
import { ManagedDisciplinesService } from './services/managed-disciplines.service';
import { DisciplinesMapper } from './mappers/disciplines.mapper';

@Module({
  imports: [
    TypeOrmModule.forFeature([DisciplineEntity, DisciplineTeacherEntity, LessonEntity, TeacherEntity, MaterialDisciplineEntity,]),
    // the lesson actor (@LessonActor() resolves it through LessonAccessService)
    LessonModule,
    DisciplineAccessModule,
  ],
  controllers: [
    DisciplinesController,
    AdminDisciplinesController,
  ],
  providers: [
    DisciplinesService,
    ManagedDisciplinesService,
    DisciplinesMapper,
  ],
  exports: [DisciplinesService,],
})
export class DisciplinesModule {}
