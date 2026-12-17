import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository, SelectQueryBuilder } from 'typeorm';
import { LessonEntity } from 'src/modules/lesson/entities/lesson.entity';
import { TeacherLessonEntity } from 'src/modules/lesson/entities/teacher-lesson.entity';
import { StudentGroupLessonEntity } from 'src/modules/lesson/entities/student-group-lesson.entity';
import { LessonDepartmentEntity } from 'src/modules/lesson/entities/lesson-department.entity';
import { LessonsGroupEntity } from 'src/modules/lesson/entities/lessons-group.entity';
import { LessonTypeEntity } from 'src/modules/lesson-types/entities/lesson-type.entity';
import { DisciplineEntity } from 'src/modules/disciplines/entities/discipline.entity';
import { LessonsService } from 'src/modules/lesson/services/lessons.service';
import { LessonAccessService } from 'src/modules/lesson/services/lesson-access.service';
import { LessonScope } from 'src/modules/lesson/models/lesson-scope.enum';
import { LessonExportKind } from '../models/lesson-export-kind.enum';
import { ILessonExportParamsModel } from '../models/lesson-export-params.model';
import { TLessonExportSource } from '../models/lesson-export-source.model';
import { ILessonExportRowModel } from '../models/lesson-export-row.model';
import { EXPORT_BATCH_SIZE } from '../lesson-exports.constants';

interface ILessonNameRow {
  lessonId: string;
  name: string;
}

/**
 * Lessons of an export. The source is fixed by the endpoint: `department` is exactly
 * GET /lessons/my?scope=department, `admin` is exactly GET /admin/lessons with the same filters.
 */
@Injectable()
export class LessonsExportDataService {
  constructor(
    private readonly lessonsService: LessonsService,
    private readonly lessonAccessService: LessonAccessService,
    @InjectRepository(TeacherLessonEntity)
    private teacherLessonRepository: Repository<TeacherLessonEntity>,
    @InjectRepository(StudentGroupLessonEntity)
    private studentGroupLessonRepository: Repository<StudentGroupLessonEntity>,
    @InjectRepository(LessonDepartmentEntity)
    private lessonDepartmentRepository: Repository<LessonDepartmentEntity>,
    @InjectRepository(LessonsGroupEntity)
    private lessonGroupsRepository: Repository<LessonsGroupEntity>,
    @InjectRepository(LessonTypeEntity)
    private lessonTypesRepository: Repository<LessonTypeEntity>,
    @InjectRepository(DisciplineEntity)
    private disciplinesRepository: Repository<DisciplineEntity>,
  ) {}

  async countLessons(kind: LessonExportKind, source: TLessonExportSource, params: ILessonExportParamsModel): Promise<number> {
    return await this.buildSourceQuery(kind, source, params).getCount();
  }

  /** Batches in (date, id) order, read by keyset so that every batch costs the same */
  async *iterateLessons(
    kind: LessonExportKind,
    source: TLessonExportSource,
    params: ILessonExportParamsModel,
  ): AsyncGenerator<ILessonExportRowModel[]> {
    let cursor: Pick<LessonEntity, 'id' | 'date'> | null = null;
    for (;;) {
      const batchQb = this.buildSourceQuery(kind, source, params)
        .select(['ls.id', 'ls.date', 'ls.duration', 'ls.name', 'ls.note', 'ls.visibility', 'ls.lessonGroupId', 'ls.lessonTypeId', 'ls.disciplineId',])
        .orderBy('ls.date', 'ASC')
        .addOrderBy('ls.id', 'ASC')
        .limit(EXPORT_BATCH_SIZE);
      if (cursor) {
        // the cursor date is re-read from the row to keep microseconds a JS Date drops; the passed one is for a row deleted meanwhile
        batchQb.andWhere(
          '(ls.date, ls.id) > (COALESCE((SELECT cur.date FROM lessons cur WHERE cur.id = :cursorId), :cursorDate), :cursorId)',
          { cursorId: cursor.id, cursorDate: cursor.date, },
        );
      }
      const lessons = await batchQb.getMany();
      if (lessons.length === 0) {
        return;
      }
      yield await this.toRows(lessons);
      if (lessons.length < EXPORT_BATCH_SIZE) {
        return;
      }
      cursor = lessons[lessons.length - 1];
    }
  }

  private buildSourceQuery(
    kind: LessonExportKind,
    source: TLessonExportSource,
    params: ILessonExportParamsModel,
  ): SelectQueryBuilder<LessonEntity> {
    switch (kind) {
      case LessonExportKind.FILTERED_LIST:
        break;
      default:
        throw new Error(`No lessons source for export kind ${String(kind)}`);
    }
    const lessonsQb = this.lessonsService.buildLessonsQuery(params);
    switch (source.type) {
      case 'department':
        return this.lessonAccessService.applyScope(lessonsQb, source.actor, [LessonScope.DEPARTMENT,]);
      case 'admin':
        return lessonsQb;
      default:
        throw new Error(`Unknown export source ${String((source as { type: unknown }).type)}`);
    }
  }

  private async toRows(lessons: LessonEntity[]): Promise<ILessonExportRowModel[]> {
    const lessonIds = lessons.map((lesson) => lesson.id);
    const lessonGroupIds = [...new Set(lessons.map((lesson) => lesson.lessonGroupId).filter((id) => id !== null)),];
    const lessonTypeIds = [...new Set(lessons.map((lesson) => lesson.lessonTypeId)),];
    const disciplineIds = [...new Set(lessons.map((lesson) => lesson.disciplineId).filter((id) => id !== null)),];

    const [teachers, studentGroups, departments, lessonGroups, lessonTypes, disciplines,] = await Promise.all([
      this.teacherLessonRepository.createQueryBuilder('tl')
        .innerJoin('tl.teacher', 't')
        .innerJoin('t.user', 'u')
        .select('tl.lesson_id', 'lessonId')
        .addSelect('u.fullName', 'name')
        .where('tl.lesson_id IN (:...lessonIds)', { lessonIds, })
        .orderBy('u.fullName', 'ASC')
        .getRawMany<ILessonNameRow>(),
      this.studentGroupLessonRepository.createQueryBuilder('sgl')
        .innerJoin('sgl.studentGroup', 'sg')
        .select('sgl.lesson_id', 'lessonId')
        .addSelect('sg.name', 'name')
        .where('sgl.lesson_id IN (:...lessonIds)', { lessonIds, })
        .orderBy('sg.name', 'ASC')
        .getRawMany<ILessonNameRow>(),
      this.lessonDepartmentRepository.createQueryBuilder('ld')
        .innerJoin('ld.department', 'd')
        .select('ld.lesson_id', 'lessonId')
        .addSelect('d.name', 'name')
        .where('ld.lesson_id IN (:...lessonIds)', { lessonIds, })
        .orderBy('d.name', 'ASC')
        .getRawMany<ILessonNameRow>(),
      lessonGroupIds.length
        ? this.lessonGroupsRepository.find({ where: { id: In(lessonGroupIds), }, select: ['id', 'name',], })
        : Promise.resolve([]),
      this.lessonTypesRepository.find({ where: { id: In(lessonTypeIds), }, select: ['id', 'name',], }),
      disciplineIds.length
        ? this.disciplinesRepository.find({
          where: { id: In(disciplineIds), },
          relations: { department: true, },
          select: { id: true, name: true, department: { id: true, name: true, }, },
        })
        : Promise.resolve([]),
    ]);

    const teacherNames = this.groupNames(teachers);
    const studentGroupNames = this.groupNames(studentGroups);
    const departmentNames = this.groupNames(departments);
    const lessonGroupNames = new Map(lessonGroups.map((group) => [group.id, group.name,]));
    const lessonTypeNames = new Map(lessonTypes.map((lessonType) => [lessonType.id, lessonType.name,]));
    const disciplineNames = new Map(disciplines.map((discipline) => [discipline.id, `${discipline.name} — ${discipline.department?.name ?? ''}`,]));

    return lessons.map((lesson) => ({
      id: lesson.id,
      date: lesson.date,
      duration: lesson.duration,
      name: lesson.name,
      note: lesson.note ?? null,
      visibility: lesson.visibility,
      lessonTypeName: lessonTypeNames.get(lesson.lessonTypeId) ?? '',
      disciplineName: lesson.disciplineId ? disciplineNames.get(lesson.disciplineId) ?? null : null,
      lessonGroupName: lesson.lessonGroupId ? lessonGroupNames.get(lesson.lessonGroupId) ?? null : null,
      teacherNames: teacherNames.get(lesson.id) ?? [],
      studentGroupNames: studentGroupNames.get(lesson.id) ?? [],
      departmentNames: departmentNames.get(lesson.id) ?? [],
    }));
  }

  private groupNames(rows: ILessonNameRow[]): Map<string, string[]> {
    const namesByLesson = new Map<string, string[]>();
    for (const { lessonId, name, } of rows) {
      const names = namesByLesson.get(lessonId) ?? [];
      names.push(name);
      namesByLesson.set(lessonId, names);
    }
    return namesByLesson;
  }
}
