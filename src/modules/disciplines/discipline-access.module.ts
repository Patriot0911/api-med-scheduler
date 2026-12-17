import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DisciplineEntity } from './entities/discipline.entity';
import { DisciplineTeacherEntity } from './entities/discipline-teacher.entity';
import { DisciplineAccessService } from './services/discipline-access.service';

/**
 * Only the discipline rules, apart from DisciplinesModule: LessonModule checks the discipline of a lesson with them,
 * while DisciplinesModule needs LessonModule for the actor — a separate module keeps the imports acyclic.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([DisciplineEntity, DisciplineTeacherEntity,]),
  ],
  providers: [DisciplineAccessService,],
  exports: [DisciplineAccessService,],
})
export class DisciplineAccessModule {}
