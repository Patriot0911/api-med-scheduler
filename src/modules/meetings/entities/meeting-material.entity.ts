import { Entity, JoinColumn, ManyToOne, PrimaryColumn, Unique } from 'typeorm';
import { DisciplineMaterialEntity } from 'src/modules/disciplines/entities/discipline-material.entity';
import { MeetingEntity } from './meeting.entity';

// a material is approved at one meeting at most
@Entity('meeting_materials')
@Unique('UQ_meeting_materials_material_id', ['materialId',])
export class MeetingMaterialEntity {
  @PrimaryColumn({ name: 'meeting_id', type: 'uuid', primaryKeyConstraintName: 'PK_meeting_materials', })
  meetingId: string;

  @PrimaryColumn({ name: 'material_id', type: 'uuid', primaryKeyConstraintName: 'PK_meeting_materials', })
  materialId: string;

  @ManyToOne(() => MeetingEntity, (meeting) => meeting.meetingMaterials, { onDelete: 'CASCADE', })
  @JoinColumn({ name: 'meeting_id', foreignKeyConstraintName: 'FK_meeting_materials_meeting_id', })
  meeting: MeetingEntity;

  @ManyToOne(() => DisciplineMaterialEntity, { onDelete: 'CASCADE', })
  @JoinColumn({ name: 'material_id', foreignKeyConstraintName: 'FK_meeting_materials_material_id', })
  material: DisciplineMaterialEntity;
}
