import { Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { TeacherEntity } from 'src/modules/users/entities/teacher.entity';
import { MeetingEntity } from './meeting.entity';

@Entity('meeting_teachers')
export class MeetingTeacherEntity {
  @PrimaryColumn({ name: 'meeting_id', type: 'uuid', primaryKeyConstraintName: 'PK_meeting_teachers', })
  meetingId: string;

  @Index('IDX_meeting_teachers_teacher_id')
  @PrimaryColumn({ name: 'teacher_id', type: 'uuid', primaryKeyConstraintName: 'PK_meeting_teachers', })
  teacherId: string;

  @ManyToOne(() => MeetingEntity, (meeting) => meeting.meetingTeachers, { onDelete: 'CASCADE', })
  @JoinColumn({ name: 'meeting_id', foreignKeyConstraintName: 'FK_meeting_teachers_meeting_id', })
  meeting: MeetingEntity;

  @ManyToOne(() => TeacherEntity, { onDelete: 'CASCADE', })
  @JoinColumn({ name: 'teacher_id', foreignKeyConstraintName: 'FK_meeting_teachers_teacher_id', })
  teacher: TeacherEntity;
}
