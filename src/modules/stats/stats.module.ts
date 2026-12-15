import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LessonModule } from 'src/modules/lesson/lesson.module';
import { SemesterModule } from 'src/modules/semester/semester.module';
import { LessonEntity } from 'src/modules/lesson/entities/lesson.entity';
import { StudentGroupEntity } from 'src/modules/student-groups/entities/student-group.entity';
import { StatsController } from './controllers/stats.controller';
import { StatsService } from './services/stats.service';
import { StatsMapper } from './mappers/stats.mapper';

@Module({
  imports: [
    LessonModule,
    SemesterModule,
    TypeOrmModule.forFeature([LessonEntity, StudentGroupEntity,]),
  ],
  controllers: [StatsController,],
  providers: [StatsService, StatsMapper,],
})
export class StatsModule {}
