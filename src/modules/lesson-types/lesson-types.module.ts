import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LessonTypeEntity } from './entities/lesson-type.entity';
import { LessonEntity } from '../lesson/entities/lesson.entity';
import { LessonTypesService } from './services/lesson-types.service';
import { LessonTypesController } from './controllers/lesson-types.controller';
import { LessonTypesMapper } from './mappers/lesson-types.mapper';

@Module({
  imports: [
    TypeOrmModule.forFeature([LessonTypeEntity, LessonEntity,]),
  ],
  controllers: [LessonTypesController,],
  providers: [
    LessonTypesService,
    LessonTypesMapper,
  ],
  exports: [LessonTypesService,],
})
export class LessonTypesModule {}
