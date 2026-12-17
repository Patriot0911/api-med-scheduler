import { CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { DisciplineEntity } from 'src/modules/disciplines/entities/discipline.entity';
import { MaterialEntity } from './material.entity';

@Entity('material_disciplines')
export class MaterialDisciplineEntity {
  @PrimaryColumn({ name: 'material_id', type: 'uuid', primaryKeyConstraintName: 'PK_material_disciplines', })
  materialId: string;

  @Index('IDX_material_disciplines_discipline_id')
  @PrimaryColumn({ name: 'discipline_id', type: 'uuid', primaryKeyConstraintName: 'PK_material_disciplines', })
  disciplineId: string;

  @ManyToOne(() => MaterialEntity, { onDelete: 'CASCADE', })
  @JoinColumn({ name: 'material_id', foreignKeyConstraintName: 'FK_material_disciplines_material_id', })
  material: MaterialEntity;

  @ManyToOne(() => DisciplineEntity, { onDelete: 'CASCADE', })
  @JoinColumn({ name: 'discipline_id', foreignKeyConstraintName: 'FK_material_disciplines_discipline_id', })
  discipline: DisciplineEntity;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz', })
  createdAt: Date;
}
