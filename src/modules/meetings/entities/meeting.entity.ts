import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { TeacherEntity } from 'src/modules/users/entities/teacher.entity';
import { MeetingDepartmentEntity } from './meeting-department.entity';
import { MeetingTeacherEntity } from './meeting-teacher.entity';
import { MeetingMaterialEntity } from './meeting-material.entity';

@Entity('meetings')
export class MeetingEntity {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_meetings', })
  id: string;

  @Column({ type: 'text', })
  title: string;

  @Index('IDX_meetings_date')
  @Column({ type: 'timestamptz', })
  date: Date;

  @Column({ type: 'int', })
  duration: number;

  @Column({ name: 'meeting_url', type: 'text', nullable: true, })
  meetingUrl: string | null;

  @Column({ type: 'text', nullable: true, })
  notes: string | null;

  @ManyToOne(() => TeacherEntity, { nullable: true, onDelete: 'SET NULL', })
  @JoinColumn({ name: 'created_by_teacher_id', foreignKeyConstraintName: 'FK_meetings_created_by_teacher_id', })
  createdByTeacher?: TeacherEntity | null;

  @Index('IDX_meetings_created_by_teacher_id')
  @Column({ name: 'created_by_teacher_id', type: 'uuid', nullable: true, })
  createdByTeacherId: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz', })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz', })
  updatedAt: Date;

  @OneToMany(() => MeetingDepartmentEntity, (meetingDepartment) => meetingDepartment.meeting)
  meetingDepartments: MeetingDepartmentEntity[];

  @OneToMany(() => MeetingTeacherEntity, (meetingTeacher) => meetingTeacher.meeting)
  meetingTeachers: MeetingTeacherEntity[];

  @OneToMany(() => MeetingMaterialEntity, (meetingMaterial) => meetingMaterial.meeting)
  meetingMaterials: MeetingMaterialEntity[];
}
