import { LessonEntity } from 'src/modules/lesson/entities/lesson.entity';
import { Entity, PrimaryGeneratedColumn, Column, OneToMany, Check, Exclusion } from 'typeorm';

export const SEMESTERS_NO_OVERLAP = 'semesters_no_overlap';

// one semester at a time; the service checks first, the constraints guard against races
@Entity('semesters')
@Check('CHK_semesters_period', '"dateFrom" <= "dateTo"')
@Exclusion(SEMESTERS_NO_OVERLAP, 'USING gist (daterange("dateFrom", "dateTo", \'[]\') WITH &&) DEFERRABLE INITIALLY IMMEDIATE')
export class SemesterEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ type: 'date', })
  dateFrom: string;

  @Column({ type: 'date', })
  dateTo: string;

  @OneToMany(() => LessonEntity, (lesson) => lesson.semester)
  lessons: LessonEntity[];
}
