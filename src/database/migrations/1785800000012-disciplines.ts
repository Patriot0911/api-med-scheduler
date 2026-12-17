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
];
const DISCIPLINE_PERMISSIONS = ['read_disciplines', 'manage_disciplines',];

/**
 * Disciplines: each belongs to one department (department_id NOT NULL, ON DELETE RESTRICT — a department with
 * disciplines cannot be deleted); the name is unique within the department. Optional author for display only
 * (ON DELETE SET NULL) and a set of teachers of any department (discipline_teachers, cascades on both sides).
 * A lesson may have a discipline: lessons.discipline_id, nullable, ON DELETE SET NULL. Existing lessons stay without one.
 * New permissions read_disciplines / manage_disciplines; no existing role gets them.
 * Guarded: dev synchronize may already have created the tables, the column or the constraints.
 * down() also rolls back the first edition of this migration (disciplines without department_id).
 */
export class Disciplines1785800000012 implements MigrationInterface {
  name = 'Disciplines1785800000012';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('disciplines'))) {
      await queryRunner.query(`
        CREATE TABLE "disciplines" (
          "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
          "name" text NOT NULL,
          "department_id" uuid NOT NULL,
          "created_by_teacher_id" uuid,
          "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
          CONSTRAINT "PK_disciplines" PRIMARY KEY ("id")
        )
      `);
    } else if (!(await queryRunner.hasColumn('disciplines', 'department_id'))) {
      // fails on existing rows: a discipline without a department has no owner to assign automatically
      await queryRunner.query('ALTER TABLE "disciplines" ADD "department_id" uuid NOT NULL');
    }
    await this.dropUniqueConstraints(queryRunner, 'disciplines');
    await queryRunner.query('ALTER TABLE "disciplines" ADD CONSTRAINT "UQ_disciplines_department_name" UNIQUE ("department_id", "name")');
    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_disciplines_department_id" ON "disciplines" ("department_id")');
    await this.dropForeignKeys(queryRunner, 'disciplines', 'department_id');
    await queryRunner.query('ALTER TABLE "disciplines" ADD CONSTRAINT "FK_disciplines_department_id" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE NO ACTION');
    await this.dropForeignKeys(queryRunner, 'disciplines', 'created_by_teacher_id');
    await queryRunner.query('ALTER TABLE "disciplines" ADD CONSTRAINT "FK_disciplines_created_by_teacher_id" FOREIGN KEY ("created_by_teacher_id") REFERENCES "teachers"("id") ON DELETE SET NULL ON UPDATE NO ACTION');

    if (!(await queryRunner.hasTable('discipline_teachers'))) {
      await queryRunner.query(`
        CREATE TABLE "discipline_teachers" (
          "discipline_id" uuid NOT NULL,
          "teacher_id" uuid NOT NULL,
          CONSTRAINT "PK_discipline_teachers" PRIMARY KEY ("discipline_id", "teacher_id")
        )
      `);
    }
    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_discipline_teachers_teacher_id" ON "discipline_teachers" ("teacher_id")');
    await this.dropForeignKeys(queryRunner, 'discipline_teachers', 'discipline_id');
    await this.dropForeignKeys(queryRunner, 'discipline_teachers', 'teacher_id');
    await queryRunner.query('ALTER TABLE "discipline_teachers" ADD CONSTRAINT "FK_discipline_teachers_discipline_id" FOREIGN KEY ("discipline_id") REFERENCES "disciplines"("id") ON DELETE CASCADE ON UPDATE NO ACTION');
    await queryRunner.query('ALTER TABLE "discipline_teachers" ADD CONSTRAINT "FK_discipline_teachers_teacher_id" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE CASCADE ON UPDATE NO ACTION');

    if (!(await queryRunner.hasColumn('lessons', 'discipline_id'))) {
      await queryRunner.query('ALTER TABLE "lessons" ADD "discipline_id" uuid');
    }
    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_lessons_discipline_id" ON "lessons" ("discipline_id")');
    await this.dropForeignKeys(queryRunner, 'lessons', 'discipline_id');
    await queryRunner.query('ALTER TABLE "lessons" ADD CONSTRAINT "FK_lessons_discipline_id" FOREIGN KEY ("discipline_id") REFERENCES "disciplines"("id") ON DELETE SET NULL ON UPDATE NO ACTION');

    await this.recreatePermissionsEnum(queryRunner, [...PERMISSIONS, ...DISCIPLINE_PERMISSIONS,], '"permissions"::text[]');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await this.recreatePermissionsEnum(
      queryRunner,
      PERMISSIONS,
      `array_remove(array_remove("permissions"::text[], '${DISCIPLINE_PERMISSIONS[0]}'), '${DISCIPLINE_PERMISSIONS[1]}')`,
    );

    if (await queryRunner.hasColumn('lessons', 'discipline_id')) {
      await this.dropForeignKeys(queryRunner, 'lessons', 'discipline_id');
      await queryRunner.query('DROP INDEX IF EXISTS "IDX_lessons_discipline_id"');
      await queryRunner.query('ALTER TABLE "lessons" DROP COLUMN "discipline_id"');
    }
    await queryRunner.query('DROP TABLE IF EXISTS "discipline_teachers"');
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_disciplines_department_id"');
    await queryRunner.query('DROP TABLE IF EXISTS "disciplines"');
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

  // synchronize (dev) may have created the old single-column UQ or the new one under another name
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
