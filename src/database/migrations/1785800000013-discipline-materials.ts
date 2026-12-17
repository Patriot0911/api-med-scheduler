import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Learning materials of a discipline: https links (title, url, optional description), at most 200 per discipline
 * (enforced by the API). Deleted with their discipline (ON DELETE CASCADE); the optional author is kept for display
 * and edit rights and becomes NULL when the teacher is deleted (ON DELETE SET NULL). New table only: permissions and
 * existing data are untouched. Guarded: dev synchronize may already have created the table or the constraints.
 */
export class DisciplineMaterials1785800000013 implements MigrationInterface {
  name = 'DisciplineMaterials1785800000013';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('discipline_materials'))) {
      await queryRunner.query(`
        CREATE TABLE "discipline_materials" (
          "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
          "discipline_id" uuid NOT NULL,
          "title" text NOT NULL,
          "url" text NOT NULL,
          "description" text,
          "created_by_teacher_id" uuid,
          "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
          "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
          CONSTRAINT "PK_discipline_materials" PRIMARY KEY ("id")
        )
      `);
    }
    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_discipline_materials_discipline_id" ON "discipline_materials" ("discipline_id")');
    await this.dropForeignKeys(queryRunner, 'discipline_materials', 'discipline_id');
    await queryRunner.query('ALTER TABLE "discipline_materials" ADD CONSTRAINT "FK_discipline_materials_discipline_id" FOREIGN KEY ("discipline_id") REFERENCES "disciplines"("id") ON DELETE CASCADE ON UPDATE NO ACTION');
    await this.dropForeignKeys(queryRunner, 'discipline_materials', 'created_by_teacher_id');
    await queryRunner.query('ALTER TABLE "discipline_materials" ADD CONSTRAINT "FK_discipline_materials_created_by_teacher_id" FOREIGN KEY ("created_by_teacher_id") REFERENCES "teachers"("id") ON DELETE SET NULL ON UPDATE NO ACTION');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_discipline_materials_discipline_id"');
    await queryRunner.query('DROP TABLE IF EXISTS "discipline_materials"');
  }

  // found by column, not by name: synchronize (dev) may have created them under other names
  private async dropForeignKeys(queryRunner: QueryRunner, table: string, column: string): Promise<void> {
    await queryRunner.query(`
      DO $$
      DECLARE fk record;
      BEGIN
        FOR fk IN
          SELECT con.conname
          FROM pg_constraint con
          JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = ANY (con.conkey)
          WHERE con.conrelid = '"${table}"'::regclass AND con.contype = 'f' AND att.attname = '${column}'
        LOOP
          EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', '${table}', fk.conname);
        END LOOP;
      END $$;
    `);
  }
}
