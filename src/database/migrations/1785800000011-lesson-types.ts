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
];
const LESSON_TYPE_PERMISSIONS = ['read_lesson_types', 'manage_lesson_types',];
const FALLBACK_LESSON_TYPE = 'Інше';

/**
 * Every lesson has a type (lecture, practical class, ...) from the lesson_types dictionary.
 * The type «Інше» is created (or reused, if a type with this name already exists) and given to all existing
 * lessons, then lessons.lesson_type_id becomes NOT NULL. A type in use cannot be deleted (FK ON DELETE RESTRICT).
 * New permissions read_lesson_types / manage_lesson_types; no existing role gets them.
 * Guarded: dev synchronize may already have created the table, the column or the constraints.
 */
export class LessonTypes1785800000011 implements MigrationInterface {
  name = 'LessonTypes1785800000011';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('lesson_types'))) {
      await queryRunner.query(`
        CREATE TABLE "lesson_types" (
          "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
          "name" text NOT NULL,
          CONSTRAINT "PK_lesson_types" PRIMARY KEY ("id"),
          CONSTRAINT "UQ_lesson_types_name" UNIQUE ("name")
        )
      `);
    }
    await queryRunner.query(
      'INSERT INTO "lesson_types" ("name") SELECT $1::text WHERE NOT EXISTS (SELECT 1 FROM "lesson_types" WHERE "name" = $1::text)',
      [FALLBACK_LESSON_TYPE,],
    );

    if (!(await queryRunner.hasColumn('lessons', 'lesson_type_id'))) {
      await queryRunner.query('ALTER TABLE "lessons" ADD "lesson_type_id" uuid');
    }
    await queryRunner.query(
      'UPDATE "lessons" SET "lesson_type_id" = (SELECT "id" FROM "lesson_types" WHERE "name" = $1::text) WHERE "lesson_type_id" IS NULL',
      [FALLBACK_LESSON_TYPE,],
    );
    await queryRunner.query('ALTER TABLE "lessons" ALTER COLUMN "lesson_type_id" SET NOT NULL');

    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_lessons_lesson_type_id" ON "lessons" ("lesson_type_id")');
    await this.dropLessonTypeForeignKeys(queryRunner);
    await queryRunner.query('ALTER TABLE "lessons" ADD CONSTRAINT "FK_lessons_lesson_type_id" FOREIGN KEY ("lesson_type_id") REFERENCES "lesson_types"("id") ON DELETE RESTRICT ON UPDATE NO ACTION');

    await this.recreatePermissionsEnum(queryRunner, [...PERMISSIONS, ...LESSON_TYPE_PERMISSIONS,], '"permissions"::text[]');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await this.recreatePermissionsEnum(
      queryRunner,
      PERMISSIONS,
      `array_remove(array_remove("permissions"::text[], '${LESSON_TYPE_PERMISSIONS[0]}'), '${LESSON_TYPE_PERMISSIONS[1]}')`,
    );

    if (await queryRunner.hasColumn('lessons', 'lesson_type_id')) {
      await this.dropLessonTypeForeignKeys(queryRunner);
      await queryRunner.query('DROP INDEX IF EXISTS "IDX_lessons_lesson_type_id"');
      await queryRunner.query('ALTER TABLE "lessons" DROP COLUMN "lesson_type_id"');
    }
    await queryRunner.query('DROP TABLE IF EXISTS "lesson_types"');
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

  // found by column, not by name: synchronize (dev) may have created it under another name
  private async dropLessonTypeForeignKeys(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      DECLARE fk record;
      BEGIN
        FOR fk IN
          SELECT con.conname
          FROM pg_constraint con
          JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = ANY (con.conkey)
          WHERE con.conrelid = 'lessons'::regclass AND con.contype = 'f' AND att.attname = 'lesson_type_id'
        LOOP
          EXECUTE format('ALTER TABLE "lessons" DROP CONSTRAINT %I', fk.conname);
        END LOOP;
      END $$;
    `);
  }
}
