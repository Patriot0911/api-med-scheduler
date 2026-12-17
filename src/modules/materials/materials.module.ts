import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MaterialEntity } from './entities/material.entity';
import { MaterialDisciplineEntity } from './entities/material-discipline.entity';
import { MaterialLessonEntity } from './entities/material-lesson.entity';
import { MeetingMaterialEntity } from '../meetings/entities/meeting-material.entity';
import { LessonModule } from '../lesson/lesson.module';
import { MaterialAccessModule } from './material-access.module';
import { MaterialsController } from './controllers/materials.controller';
import { LinkedMaterialsController } from './controllers/linked-materials.controller';
import { AdminMaterialsController } from './controllers/admin-materials.controller';
import { MaterialsService } from './services/materials.service';
import { ManagedMaterialsService } from './services/managed-materials.service';
import { MaterialsMapper } from './mappers/materials.mapper';

@Module({
  imports: [
    TypeOrmModule.forFeature([MaterialEntity, MaterialDisciplineEntity, MaterialLessonEntity, MeetingMaterialEntity,]),
    // the lesson actor (@LessonActor() resolves it through LessonAccessService)
    LessonModule,
    MaterialAccessModule,
  ],
  controllers: [
    MaterialsController,
    LinkedMaterialsController,
    AdminMaterialsController,
  ],
  providers: [
    MaterialsService,
    ManagedMaterialsService,
    MaterialsMapper,
  ],
})
export class MaterialsModule {}
