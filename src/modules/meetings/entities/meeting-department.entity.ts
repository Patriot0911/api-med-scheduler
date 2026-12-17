import { Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { DepartmentEntity } from 'src/modules/departments/entities/department.entity';
import { MeetingEntity } from './meeting.entity';

@Entity('meeting_departments')
export class MeetingDepartmentEntity {
  @PrimaryColumn({ name: 'meeting_id', type: 'uuid', primaryKeyConstraintName: 'PK_meeting_departments', })
  meetingId: string;

  @Index('IDX_meeting_departments_department_id')
  @PrimaryColumn({ name: 'department_id', type: 'uuid', primaryKeyConstraintName: 'PK_meeting_departments', })
  departmentId: string;

  @ManyToOne(() => MeetingEntity, (meeting) => meeting.meetingDepartments, { onDelete: 'CASCADE', })
  @JoinColumn({ name: 'meeting_id', foreignKeyConstraintName: 'FK_meeting_departments_meeting_id', })
  meeting: MeetingEntity;

  @ManyToOne(() => DepartmentEntity, { onDelete: 'CASCADE', })
  @JoinColumn({ name: 'department_id', foreignKeyConstraintName: 'FK_meeting_departments_department_id', })
  department: DepartmentEntity;
}
