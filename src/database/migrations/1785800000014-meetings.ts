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
];
const MEETING_PERMISSIONS = ['read_meetings', 'manage_meetings',];

/**
 * Meetings of teachers, apart from lessons: title, start date, duration, optional https link and notes, optional author
 * (ON DELETE SET NULL). Participants — departments (meeting_departments) and individual teachers (meeting_teachers);
 * approved discipline materials — meeting_materials, a material at one meeting at most (UQ on material_id). All join
 * tables cascade on both sides. New permissions read_meetings / manage_meetings; no existing role gets them.
 * New tables only, existing data untouched. Guarded: dev synchronize may already have created the tables or the constraints.
 */
export class Meetings1785800000014 implements MigrationInterface {
  name = 'Meetings1785800000014';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('meetings'))) {
      await queryRunner.query(`
        CREATE TABLE "meetings" (
          "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
          "title" text NOT NULL,
          "date" TIMESTAMP WITH TIME ZONE NOT NULL,
          "duration" integer NOT NULL,
          "meeting_url" text,
          "notes" text,
          "created_by_teacher_id" uuid,
          "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
          "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
          CONSTRAINT "PK_meetings" PRIMARY KEY ("id")
        )
      `);
    }
    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_meetings_date" ON "meetings" ("date")');
    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_meetings_created_by_teacher_id" ON "meetings" ("created_by_teacher_id")');
    await this.dropForeignKeys(queryRunner, 'meetings', 'created_by_teacher_id');
    await queryRunner.query('ALTER TABLE "meetings" ADD CONSTRAINT "FK_meetings_created_by_teacher_id" FOREIGN KEY ("created_by_teacher_id") REFERENCES "teachers"("id") ON DELETE SET NULL ON UPDATE NO ACTION');

    await this.createJoinTable(queryRunner, 'meeting_departments', 'department_id', 'departments');
    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_meeting_departments_department_id" ON "meeting_departments" ("department_id")');

    await this.createJoinTable(queryRunner, 'meeting_teachers', 'teacher_id', 'teachers');
    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_meeting_teachers_teacher_id" ON "meeting_teachers" ("teacher_id")');

    await this.createJoinTable(queryRunner, 'meeting_materials', 'material_id', 'discipline_materials');
    await this.dropUniqueConstraints(queryRunner, 'meeting_materials');
    await queryRunner.query('ALTER TABLE "meeting_materials" ADD CONSTRAINT "UQ_meeting_materials_material_id" UNIQUE ("material_id")');

    await this.recreatePermissionsEnum(queryRunner, [...PERMISSIONS, ...MEETING_PERMISSIONS,], '"permissions"::text[]');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await this.recreatePermissionsEnum(
      queryRunner,
      PERMISSIONS,
      `array_remove(array_remove("permissions"::text[], '${MEETING_PERMISSIONS[0]}'), '${MEETING_PERMISSIONS[1]}')`,
    );
    await queryRunner.query('DROP TABLE IF EXISTS "meeting_materials"');
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_meeting_teachers_teacher_id"');
    await queryRunner.query('DROP TABLE IF EXISTS "meeting_teachers"');
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_meeting_departments_department_id"');
    await queryRunner.query('DROP TABLE IF EXISTS "meeting_departments"');
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_meetings_created_by_teacher_id"');
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_meetings_date"');
    await queryRunner.query('DROP TABLE IF EXISTS "meetings"');
  }

  /** PK (meeting_id, <column>), both FKs ON DELETE CASCADE */
  private async createJoinTable(queryRunner: QueryRunner, table: string, column: string, referencedTable: string): Promise<void> {
    if (!(await queryRunner.hasTable(table))) {
      await queryRunner.query(`
        CREATE TABLE "${table}" (
          "meeting_id" uuid NOT NULL,
          "${column}" uuid NOT NULL,
          CONSTRAINT "PK_${table}" PRIMARY KEY ("meeting_id", "${column}")
        )
      `);
    }
    await this.dropForeignKeys(queryRunner, table, 'meeting_id');
    await this.dropForeignKeys(queryRunner, table, column);
    await queryRunner.query(`ALTER TABLE "${table}" ADD CONSTRAINT "FK_${table}_meeting_id" FOREIGN KEY ("meeting_id") REFERENCES "meetings"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "${table}" ADD CONSTRAINT "FK_${table}_${column}" FOREIGN KEY ("${column}") REFERENCES "${referencedTable}"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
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
