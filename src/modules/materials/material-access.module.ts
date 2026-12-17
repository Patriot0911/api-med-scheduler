import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MaterialEntity } from './entities/material.entity';
import { DisciplineEntity } from '../disciplines/entities/discipline.entity';
import { LessonEntity } from '../lesson/entities/lesson.entity';
import { MeetingEntity } from '../meetings/entities/meeting.entity';
import { LessonModule } from '../lesson/lesson.module';
import { DisciplineAccessModule } from '../disciplines/discipline-access.module';
import { MeetingAccessModule } from '../meetings/meeting-access.module';
import { MaterialAccessService } from './services/material-access.service';

/**
 * Only the material rules, apart from MaterialsModule: MeetingsModule checks the materials of a meeting with them.
 * It depends on the lesson, discipline and meeting rules but on no feature module, so the imports stay acyclic.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([MaterialEntity, DisciplineEntity, LessonEntity, MeetingEntity,]),
    LessonModule,
    DisciplineAccessModule,
    MeetingAccessModule,
  ],
  providers: [MaterialAccessService,],
  exports: [MaterialAccessService,],
})
export class MaterialAccessModule {}
