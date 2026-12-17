import { Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { TeacherEntity } from 'src/modules/users/entities/teacher.entity';
import { DisciplineEntity } from './discipline.entity';

@Entity('discipline_teachers')
export class DisciplineTeacherEntity {
  @PrimaryColumn({ name: 'discipline_id', type: 'uuid', primaryKeyConstraintName: 'PK_discipline_teachers', })
  disciplineId: string;

  @Index('IDX_discipline_teachers_teacher_id')
  @PrimaryColumn({ name: 'teacher_id', type: 'uuid', primaryKeyConstraintName: 'PK_discipline_teachers', })
  teacherId: string;

  @ManyToOne(() => DisciplineEntity, (discipline) => discipline.disciplineTeachers, { onDelete: 'CASCADE', })
  @JoinColumn({ name: 'discipline_id', foreignKeyConstraintName: 'FK_discipline_teachers_discipline_id', })
  discipline: DisciplineEntity;

  @ManyToOne(() => TeacherEntity, { onDelete: 'CASCADE', })
  @JoinColumn({ name: 'teacher_id', foreignKeyConstraintName: 'FK_discipline_teachers_teacher_id', })
  teacher: TeacherEntity;
}
