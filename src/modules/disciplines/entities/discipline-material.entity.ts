import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { TeacherEntity } from 'src/modules/users/entities/teacher.entity';
import { DisciplineEntity } from './discipline.entity';

@Entity('discipline_materials')
export class DisciplineMaterialEntity {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_discipline_materials', })
  id: string;

  @ManyToOne(() => DisciplineEntity, { nullable: false, onDelete: 'CASCADE', })
  @JoinColumn({ name: 'discipline_id', foreignKeyConstraintName: 'FK_discipline_materials_discipline_id', })
  discipline?: DisciplineEntity;

  @Index('IDX_discipline_materials_discipline_id')
  @Column({ name: 'discipline_id', type: 'uuid', })
  disciplineId: string;

  @Column({ type: 'text', })
  title: string;

  @Column({ type: 'text', })
  url: string;

  @Column({ type: 'text', nullable: true, })
  description: string | null;

  @ManyToOne(() => TeacherEntity, { nullable: true, onDelete: 'SET NULL', })
  @JoinColumn({ name: 'created_by_teacher_id', foreignKeyConstraintName: 'FK_discipline_materials_created_by_teacher_id', })
  createdByTeacher?: TeacherEntity | null;

  @Column({ name: 'created_by_teacher_id', type: 'uuid', nullable: true, })
  createdByTeacherId: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz', })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz', })
  updatedAt: Date;
}
