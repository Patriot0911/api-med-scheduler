import { CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { LessonEntity } from 'src/modules/lesson/entities/lesson.entity';
import { MaterialEntity } from './material.entity';

@Entity('material_lessons')
export class MaterialLessonEntity {
  @PrimaryColumn({ name: 'material_id', type: 'uuid', primaryKeyConstraintName: 'PK_material_lessons', })
  materialId: string;

  @Index('IDX_material_lessons_lesson_id')
  @PrimaryColumn({ name: 'lesson_id', type: 'uuid', primaryKeyConstraintName: 'PK_material_lessons', })
  lessonId: string;

  @ManyToOne(() => MaterialEntity, { onDelete: 'CASCADE', })
  @JoinColumn({ name: 'material_id', foreignKeyConstraintName: 'FK_material_lessons_material_id', })
  material: MaterialEntity;

  @ManyToOne(() => LessonEntity, { onDelete: 'CASCADE', })
  @JoinColumn({ name: 'lesson_id', foreignKeyConstraintName: 'FK_material_lessons_lesson_id', })
  lesson: LessonEntity;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz', })
  createdAt: Date;
}
