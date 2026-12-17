import { MigrationInterface, QueryRunner } from 'typeorm';

const PERMISSIONS = [
  'read_groups',
  'manage_groups',
  'read_roles',
  'manage_roles',
  'read_users',
  'manage_users',
  'read_lessons',
  'manage_lessons',
  'read_comments',
  'manage_comments',
  'admin',
  'read_departments',
  'manage_departments',
  'read_lesson_types',
  'manage_lesson_types',
  'read_disciplines',
  'manage_disciplines',
  'read_meetings',
  'manage_meetings',
];
const READ_MATERIALS = 'read_materials';
const MANAGE_MATERIALS = 'manage_materials';

/**
 * A material becomes a teacher's own resource (library) instead of belonging to one discipline:
 * discipline_materials → materials without discipline_id; links many-to-many with disciplines (material_disciplines),
 * lessons (material_lessons) and meetings (meeting_materials, no longer unique per material — a material may be linked
 * to any number of meetings; + created_at). Deleting a discipline, lesson or meeting only removes the link.
 * Data: every material keeps its id, author (or none) and dates and gets a link to its former discipline (created_at of
 * the link = created_at of the material); meeting links stay as they are. Roles with read_disciplines / manage_disciplines
 * get read_materials / manage_materials, so nobody loses access to the admin materials page.
 * down() is lossy: a material gets back the first of its disciplines (by link created_at, then discipline_id), materials
 * without disciplines are deleted with their links, lesson links and extra discipline links are dropped, a material
 * keeps only its earliest meeting link (created_at, then meeting_id).
 * Guarded: dev synchronize may already have created the new tables or renamed the constraints.
 */
export class MaterialsLibrary1785800000015 implements MigrationInterface {
  name = 'MaterialsLibrary1785800000015';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasOld = await queryRunner.hasTable('discipline_materials');
    const hasNew = await queryRunner.hasTable('materials');
    if (hasOld && !hasNew) {
      await queryRunner.query('ALTER TABLE "discipline_materials" RENAME TO "materials"');
    } else if (!hasNew) {
      await queryRunner.query(`
        CREATE TABLE "materials" (
          "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
          "title" text NOT NULL,
          "url" text NOT NULL,
          "description" text,
          "created_by_teacher_id" uuid,
          "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
          "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
          CONSTRAINT "PK_materials" PRIMARY KEY ("id")
        )
      `);
    } else if (hasOld) {
      // synchronize (dev) created an empty materials table next to the old one
      await queryRunner.query(`
        INSERT INTO "materials" ("id", "title", "url", "description", "created_by_teacher_id", "created_at", "updated_at")
        SELECT "id", "title", "url", "description", "created_by_teacher_id", "created_at", "updated_at" FROM "discipline_materials"
        ON CONFLICT ("id") DO NOTHING
      `);
    }
    await this.renamePrimaryKey(queryRunner, 'materials', 'PK_materials');

    await this.createLinkTable(queryRunner, 'material_disciplines', 'discipline_id', 'disciplines');
    const linksSource = hasOld && hasNew ? 'discipline_materials' : 'materials';
    if (await queryRunner.hasColumn(linksSource, 'discipline_id')) {
      await queryRunner.query(`
        INSERT INTO "material_disciplines" ("material_id", "discipline_id", "created_at")
        SELECT "id", "discipline_id", "created_at" FROM "${linksSource}" WHERE "discipline_id" IS NOT NULL
        ON CONFLICT DO NOTHING
      `);
    }
    await this.createLinkTable(queryRunner, 'material_lessons', 'lesson_id', 'lessons');

    if (await queryRunner.hasTable('meeting_materials')) {
      await this.dropForeignKeys(queryRunner, 'meeting_materials', 'material_id');
    }
    if (hasOld && hasNew) {
      await queryRunner.query('DROP TABLE "discipline_materials"');
    }
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_discipline_materials_discipline_id"');
    await queryRunner.query('ALTER TABLE "materials" DROP COLUMN IF EXISTS "discipline_id"');

    await this.dropForeignKeys(queryRunner, 'materials', 'created_by_teacher_id');
    await queryRunner.query('ALTER TABLE "materials" ADD CONSTRAINT "FK_materials_created_by_teacher_id" FOREIGN KEY ("created_by_teacher_id") REFERENCES "teachers"("id") ON DELETE SET NULL ON UPDATE NO ACTION');
    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_materials_created_by_teacher_id" ON "materials" ("created_by_teacher_id")');

    if (await queryRunner.hasTable('meeting_materials')) {
      await this.dropUniqueConstraints(queryRunner, 'meeting_materials');
      await queryRunner.query('ALTER TABLE "meeting_materials" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()');
      await queryRunner.query('ALTER TABLE "meeting_materials" ADD CONSTRAINT "FK_meeting_materials_material_id" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE CASCADE ON UPDATE NO ACTION');
      await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_meeting_materials_material_id" ON "meeting_materials" ("material_id")');
    }

    const [{ exists: hasMaterialPermissions, },] = await queryRunner.query(
      `SELECT EXISTS (
        SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
        WHERE t.typname = 'roles_permissions_enum' AND e.enumlabel = '${READ_MATERIALS}'
      ) AS "exists"`,
    ) as { exists: boolean }[];
    if (!hasMaterialPermissions) {
      await this.recreatePermissionsEnum(queryRunner, [...PERMISSIONS, READ_MATERIALS, MANAGE_MATERIALS,], '"permissions"::text[]');
    }
    await this.grantWith(queryRunner, 'read_disciplines', READ_MATERIALS);
    await this.grantWith(queryRunner, 'manage_disciplines', MANAGE_MATERIALS);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await this.recreatePermissionsEnum(
      queryRunner,
      PERMISSIONS,
      `array_remove(array_remove("permissions"::text[], '${READ_MATERIALS}'), '${MANAGE_MATERIALS}')`,
    );

    await queryRunner.query('DROP INDEX IF EXISTS "IDX_material_lessons_lesson_id"');
    await queryRunner.query('DROP TABLE IF EXISTS "material_lessons"');

    await queryRunner.query('ALTER TABLE "materials" ADD COLUMN "discipline_id" uuid');
    await queryRunner.query(`
      UPDATE "materials" mt SET "discipline_id" = (
        SELECT md."discipline_id" FROM "material_disciplines" md
        WHERE md."material_id" = mt."id"
        ORDER BY md."created_at", md."discipline_id"
        LIMIT 1
      )
    `);
    await queryRunner.query('DELETE FROM "materials" WHERE "discipline_id" IS NULL');
    await queryRunner.query('ALTER TABLE "materials" ALTER COLUMN "discipline_id" SET NOT NULL');
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_material_disciplines_discipline_id"');
    await queryRunner.query('DROP TABLE IF EXISTS "material_disciplines"');
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_materials_created_by_teacher_id"');
    await queryRunner.query('ALTER TABLE "materials" RENAME TO "discipline_materials"');
    await this.renamePrimaryKey(queryRunner, 'discipline_materials', 'PK_discipline_materials');
    await this.dropForeignKeys(queryRunner, 'discipline_materials', 'created_by_teacher_id');
    await queryRunner.query('ALTER TABLE "discipline_materials" ADD CONSTRAINT "FK_discipline_materials_created_by_teacher_id" FOREIGN KEY ("created_by_teacher_id") REFERENCES "teachers"("id") ON DELETE SET NULL ON UPDATE NO ACTION');
    await queryRunner.query('ALTER TABLE "discipline_materials" ADD CONSTRAINT "FK_discipline_materials_discipline_id" FOREIGN KEY ("discipline_id") REFERENCES "disciplines"("id") ON DELETE CASCADE ON UPDATE NO ACTION');
    await queryRunner.query('CREATE INDEX "IDX_discipline_materials_discipline_id" ON "discipline_materials" ("discipline_id")');

    await queryRunner.query(`
      DELETE FROM "meeting_materials" mm
      USING "meeting_materials" earlier
      WHERE earlier."material_id" = mm."material_id"
        AND (earlier."created_at", earlier."meeting_id") < (mm."created_at", mm."meeting_id")
    `);
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_meeting_materials_material_id"');
    await queryRunner.query('ALTER TABLE "meeting_materials" DROP COLUMN "created_at"');
    await queryRunner.query('ALTER TABLE "meeting_materials" ADD CONSTRAINT "UQ_meeting_materials_material_id" UNIQUE ("material_id")');
  }

  /** PK (material_id, <column>), both FKs ON DELETE CASCADE, an index on <column> */
  private async createLinkTable(queryRunner: QueryRunner, table: string, column: string, referencedTable: string): Promise<void> {
    if (!(await queryRunner.hasTable(table))) {
      await queryRunner.query(`
        CREATE TABLE "${table}" (
          "material_id" uuid NOT NULL,
          "${column}" uuid NOT NULL,
          "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
          CONSTRAINT "PK_${table}" PRIMARY KEY ("material_id", "${column}")
        )
      `);
    }
    await this.dropForeignKeys(queryRunner, table, 'material_id');
    await this.dropForeignKeys(queryRunner, table, column);
    await queryRunner.query(`ALTER TABLE "${table}" ADD CONSTRAINT "FK_${table}_material_id" FOREIGN KEY ("material_id") REFERENCES "materials"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "${table}" ADD CONSTRAINT "FK_${table}_${column}" FOREIGN KEY ("${column}") REFERENCES "${referencedTable}"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_${table}_${column}" ON "${table}" ("${column}")`);
  }

  private async grantWith(queryRunner: QueryRunner, existing: string, granted: string): Promise<void> {
    await queryRunner.query(`
      UPDATE "roles" SET "permissions" = array_append("permissions", '${granted}')
      WHERE '${existing}' = ANY ("permissions") AND NOT ('${granted}' = ANY ("permissions"))
    `);
  }

  private async recreatePermissionsEnum(queryRunner: QueryRunner, values: string[], usingExpression: string): Promise<void> {
    await queryRunner.query('ALTER TYPE roles_permissions_enum RENAME TO roles_permissions_enum_old');
    await queryRunner.query(`CREATE TYPE roles_permissions_enum AS ENUM (${values.map((value) => `'${value}'`).join(', ')})`);
    await queryRunner.query(`
      ALTER TABLE "roles" ALTER COLUMN "permissions" TYPE roles_permissions_enum[]
      USING (${usingExpression})::roles_permissions_enum[]
    `);
    await queryRunner.query('DROP TYPE roles_permissions_enum_old');
  }

  private async renamePrimaryKey(queryRunner: QueryRunner, table: string, name: string): Promise<void> {
    await queryRunner.query(`
      DO $$
      DECLARE pk record;
      BEGIN
        FOR pk IN SELECT conname FROM pg_constraint WHERE conrelid = '"${table}"'::regclass AND contype = 'p' AND conname <> '${name}'
        LOOP
          EXECUTE format('ALTER TABLE %I RENAME CONSTRAINT %I TO %I', '${table}', pk.conname, '${name}');
        END LOOP;
      END $$;
    `);
  }

  // synchronize (dev) may have created the unique constraint under another name
  private async dropUniqueConstraints(queryRunner: QueryRunner, table: string): Promise<void> {
    await queryRunner.query(`
      DO $$
      DECLARE uq record;
      BEGIN
        FOR uq IN SELECT conname FROM pg_constraint WHERE conrelid = '"${table}"'::regclass AND contype = 'u'
        LOOP
          EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', '${table}', uq.conname);
        END LOOP;
      END $$;
    `);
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
