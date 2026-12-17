import { CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { MaterialEntity } from 'src/modules/materials/entities/material.entity';
import { MeetingEntity } from './meeting.entity';

@Entity('meeting_materials')
export class MeetingMaterialEntity {
  @PrimaryColumn({ name: 'meeting_id', type: 'uuid', primaryKeyConstraintName: 'PK_meeting_materials', })
  meetingId: string;

  @Index('IDX_meeting_materials_material_id')
  @PrimaryColumn({ name: 'material_id', type: 'uuid', primaryKeyConstraintName: 'PK_meeting_materials', })
  materialId: string;

  @ManyToOne(() => MeetingEntity, (meeting) => meeting.meetingMaterials, { onDelete: 'CASCADE', })
  @JoinColumn({ name: 'meeting_id', foreignKeyConstraintName: 'FK_meeting_materials_meeting_id', })
  meeting: MeetingEntity;

  @ManyToOne(() => MaterialEntity, { onDelete: 'CASCADE', })
  @JoinColumn({ name: 'material_id', foreignKeyConstraintName: 'FK_meeting_materials_material_id', })
  material: MaterialEntity;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz', })
  createdAt: Date;
}
