import { Column, Entity, PrimaryGeneratedColumn, Unique } from 'typeorm';

@Entity('lesson_types')
@Unique('UQ_lesson_types_name', ['name',])
export class LessonTypeEntity {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_lesson_types', })
  id: string;

  @Column({ type: 'text', })
  name: string;
}
