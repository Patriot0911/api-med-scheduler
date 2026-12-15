import { MigrationInterface, QueryRunner } from 'typeorm';

interface ISemesterRow {
  id: string;
  name: string;
  dateFrom: string;
  dateTo: string;
}

interface IOverlapRow extends ISemesterRow {
  otherId: string;
  otherName: string;
  otherDateFrom: string;
  otherDateTo: string;
}

/**
 * A semester is a range of calendar days [dateFrom, dateTo], inclusive, and at most one semester covers any day.
 * Dates become `date`: the stored timestamps are midnight UTC of the chosen day (or a few hours later on a dev
 * machine east of UTC), so the date part is kept as is, with no time zone conversion.
 * Rows with dateFrom > dateTo or overlapping semesters stop the migration before anything changes: fixing dates
 * silently would change data behind the admin's back. Deleting a semester now detaches its lessons
 * (FK ON DELETE SET NULL); lessons are not touched by the migration.
 * Idempotent: in dev synchronize runs first and may already have created the constraints or the FK.
 */
export class SemesterPeriods1785800000010 implements MigrationInterface {
  name = 'SemesterPeriods1785800000010';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await this.assertValidPeriods(queryRunner);

    await queryRunner.query('ALTER TABLE "semesters" ALTER COLUMN "dateFrom" TYPE date USING "dateFrom"::date');
    await queryRunner.query('ALTER TABLE "semesters" ALTER COLUMN "dateTo" TYPE date USING "dateTo"::date');

    await queryRunner.query('ALTER TABLE "semesters" DROP CONSTRAINT IF EXISTS "CHK_semesters_period"');
    await queryRunner.query('ALTER TABLE "semesters" ADD CONSTRAINT "CHK_semesters_period" CHECK ("dateFrom" <= "dateTo")');
    // ranges have their own GiST operator class, btree_gist is not needed
    await queryRunner.query('ALTER TABLE "semesters" DROP CONSTRAINT IF EXISTS "semesters_no_overlap"');
    await queryRunner.query(`
      ALTER TABLE "semesters" ADD CONSTRAINT "semesters_no_overlap"
      EXCLUDE USING gist (daterange("dateFrom", "dateTo", '[]') WITH &&) DEFERRABLE INITIALLY IMMEDIATE
    `);

    await this.dropSemesterForeignKeys(queryRunner);
    await queryRunner.query('ALTER TABLE "lessons" ADD CONSTRAINT "FK_lessons_semester_id" FOREIGN KEY ("semester_id") REFERENCES "semesters"("id") ON DELETE SET NULL ON UPDATE NO ACTION');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await this.dropSemesterForeignKeys(queryRunner);
    await queryRunner.query('ALTER TABLE "lessons" ADD CONSTRAINT "FK_f8cc00c650e301141d9a61f9064" FOREIGN KEY ("semester_id") REFERENCES "semesters"("id") ON DELETE NO ACTION ON UPDATE NO ACTION');

    await queryRunner.query('ALTER TABLE "semesters" DROP CONSTRAINT IF EXISTS "semesters_no_overlap"');
    await queryRunner.query('ALTER TABLE "semesters" DROP CONSTRAINT IF EXISTS "CHK_semesters_period"');

    await queryRunner.query('ALTER TABLE "semesters" ALTER COLUMN "dateFrom" TYPE TIMESTAMP USING "dateFrom"::timestamp');
    await queryRunner.query('ALTER TABLE "semesters" ALTER COLUMN "dateTo" TYPE TIMESTAMP USING "dateTo"::timestamp');
  }

  private async assertValidPeriods(queryRunner: QueryRunner): Promise<void> {
    const reversed = (await queryRunner.query(`
      SELECT "id", "name", "dateFrom"::date::text AS "dateFrom", "dateTo"::date::text AS "dateTo"
      FROM "semesters"
      WHERE "dateFrom"::date > "dateTo"::date
      ORDER BY "dateFrom", "id"
    `)) as ISemesterRow[];
    const overlapping = (await queryRunner.query(`
      SELECT
        a."id", a."name", a."dateFrom"::date::text AS "dateFrom", a."dateTo"::date::text AS "dateTo",
        b."id" AS "otherId", b."name" AS "otherName", b."dateFrom"::date::text AS "otherDateFrom", b."dateTo"::date::text AS "otherDateTo"
      FROM "semesters" a
      JOIN "semesters" b ON a."id" < b."id"
        AND a."dateFrom"::date <= b."dateTo"::date
        AND b."dateFrom"::date <= a."dateTo"::date
      WHERE a."dateFrom"::date <= a."dateTo"::date AND b."dateFrom"::date <= b."dateTo"::date
      ORDER BY a."dateFrom", a."id", b."dateFrom", b."id"
    `)) as IOverlapRow[];
    if (reversed.length === 0 && overlapping.length === 0) {
      return;
    }

    const lines = [
      ...reversed.map((row) => `dateFrom > dateTo: ${row.id} "${row.name}" ${row.dateFrom}..${row.dateTo}`),
      ...overlapping.map((row) => `overlap: ${row.id} "${row.name}" ${row.dateFrom}..${row.dateTo}`
        + ` and ${row.otherId} "${row.otherName}" ${row.otherDateFrom}..${row.otherDateTo}`),
    ];
    throw new Error(
      'Semester periods must be fixed by hand before this migration (nothing was changed):\n' + lines.join('\n'),
    );
  }

  private async dropSemesterForeignKeys(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      DECLARE fk record;
      BEGIN
        FOR fk IN
          SELECT con.conname
          FROM pg_constraint con
          JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = ANY (con.conkey)
          WHERE con.conrelid = 'lessons'::regclass AND con.contype = 'f' AND att.attname = 'semester_id'
        LOOP
          EXECUTE format('ALTER TABLE "lessons" DROP CONSTRAINT %I', fk.conname);
        END LOOP;
      END $$;
    `);
  }
}
