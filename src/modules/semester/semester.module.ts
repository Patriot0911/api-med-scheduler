import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SemesterEntity } from './entities/semester.entity';
import { SemestersService } from './services/semesters.service';
import { SemestersController } from './controllers/semesters.controller';
import { SemestersMapper } from './mappers/semesters.mapper';
import { SemesterResolver } from './services/semester-resolver.service';
import { LessonEntity } from '../lesson/entities/lesson.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([SemesterEntity, LessonEntity,]),
  ],
  controllers: [SemestersController,],
  providers: [
    SemestersService,
    SemestersMapper,
    SemesterResolver,
  ],
  exports: [SemestersService, SemesterResolver,],
})
export class SemesterModule {}
