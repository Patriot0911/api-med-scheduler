import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { TeacherEntity } from 'src/modules/users/entities/teacher.entity';

@Entity('materials')
export class MaterialEntity {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_materials', })
  id: string;

  @Column({ type: 'text', })
  title: string;

  @Column({ type: 'text', })
  url: string;

  @Column({ type: 'text', nullable: true, })
  description: string | null;

  @ManyToOne(() => TeacherEntity, { nullable: true, onDelete: 'SET NULL', })
  @JoinColumn({ name: 'created_by_teacher_id', foreignKeyConstraintName: 'FK_materials_created_by_teacher_id', })
  createdByTeacher?: TeacherEntity | null;

  @Index('IDX_materials_created_by_teacher_id')
  @Column({ name: 'created_by_teacher_id', type: 'uuid', nullable: true, })
  createdByTeacherId: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz', })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz', })
  updatedAt: Date;
}
