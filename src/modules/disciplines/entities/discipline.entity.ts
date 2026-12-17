import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, Unique } from 'typeorm';
import { TeacherEntity } from 'src/modules/users/entities/teacher.entity';
import { DepartmentEntity } from 'src/modules/departments/entities/department.entity';
import { DisciplineTeacherEntity } from './discipline-teacher.entity';

@Entity('disciplines')
@Unique('UQ_disciplines_department_name', ['departmentId', 'name',])
export class DisciplineEntity {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_disciplines', })
  id: string;

  @Column({ type: 'text', })
  name: string;

  // a department with disciplines cannot be deleted
  @ManyToOne(() => DepartmentEntity, { nullable: false, onDelete: 'RESTRICT', })
  @JoinColumn({ name: 'department_id', foreignKeyConstraintName: 'FK_disciplines_department_id', })
  department?: DepartmentEntity;

  @Index('IDX_disciplines_department_id')
  @Column({ name: 'department_id', type: 'uuid', })
  departmentId: string;

  // display only, grants no rights
  @ManyToOne(() => TeacherEntity, { nullable: true, onDelete: 'SET NULL', })
  @JoinColumn({ name: 'created_by_teacher_id', foreignKeyConstraintName: 'FK_disciplines_created_by_teacher_id', })
  createdByTeacher?: TeacherEntity | null;

  @Column({ name: 'created_by_teacher_id', type: 'uuid', nullable: true, })
  createdByTeacherId: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz', })
  createdAt: Date;

  @OneToMany(() => DisciplineTeacherEntity, (disciplineTeacher) => disciplineTeacher.discipline)
  disciplineTeachers: DisciplineTeacherEntity[];
}
