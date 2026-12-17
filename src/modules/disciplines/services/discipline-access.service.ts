import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ObjectLiteral, Repository, SelectQueryBuilder } from 'typeorm';
import { DisciplineTeacherEntity } from '../entities/discipline-teacher.entity';
import { DisciplineEntity } from '../entities/discipline.entity';
import { IDisciplineItemModel } from '../models/discipline-item.model';
import { ILessonActorModel } from 'src/modules/lesson/models/lesson-actor.model';
import { AppForbiddenException } from 'src/shared/exceptions/app.exception';
import { ErrorCode } from 'src/shared/models/error-code.enum';

type TDisciplineOwner = Pick<DisciplineEntity, 'departmentId'>;

/**
 * Disciplines in the teacher domain: rights come from heading a department, not from permissions.
 * A discipline belongs to one department and is managed by its head. The admin panel works without these rules.
 */
@Injectable()
export class DisciplineAccessService {
  constructor(
    @InjectRepository(DisciplineEntity)
    private disciplinesRepository: Repository<DisciplineEntity>,
    @InjectRepository(DisciplineTeacherEntity)
    private disciplineTeachersRepository: Repository<DisciplineTeacherEntity>,
  ) {}

  canManage(actor: ILessonActorModel): boolean {
    return !!actor.headOfDepartmentId;
  }

  canEdit(actor: ILessonActorModel, discipline: TDisciplineOwner): boolean {
    return this.canManage(actor) && discipline.departmentId === actor.headOfDepartmentId;
  }

  assertCanManage(actor: ILessonActorModel): asserts actor is ILessonActorModel & { headOfDepartmentId: string } {
    if (!this.canManage(actor)) {
      throw new AppForbiddenException(ErrorCode.DisciplineForbidden, 'Only heads of departments can manage disciplines');
    }
  }

  assertCanEdit(actor: ILessonActorModel, discipline: TDisciplineOwner): void {
    if (!this.canEdit(actor, discipline)) {
      throw new AppForbiddenException(ErrorCode.DisciplineForbidden, 'Only the head of the discipline department can manage it');
    }
  }

  withFlags<T extends IDisciplineItemModel>(actor: ILessonActorModel, item: T): T {
    return { ...item, canEdit: this.canEdit(actor, item), };
  }

  /**
   * Setting a discipline on a lesson: a teacher of the discipline or the head of its department.
   * Only a new value is checked, so a lesson keeps its discipline after the teacher leaves it.
   */
  async canUseDiscipline(actor: ILessonActorModel, disciplineId: string): Promise<boolean> {
    if (actor.headOfDepartmentId
      && await this.disciplinesRepository.existsBy({ id: disciplineId, departmentId: actor.headOfDepartmentId, })) {
      return true;
    }
    return !!actor.teacherId
      && await this.disciplineTeachersRepository.existsBy({ disciplineId, teacherId: actor.teacherId, });
  }

  async assertCanUseDiscipline(actor: ILessonActorModel, disciplineId: string): Promise<void> {
    if (!await this.canUseDiscipline(actor, disciplineId)) {
      throw new AppForbiddenException(
        ErrorCode.DisciplineForbidden,
        'Only teachers of the discipline and the head of its department can choose it',
        { field: 'disciplineId', },
      );
    }
  }

  /** Same rule as canUseDiscipline, as a query condition on the given discipline alias */
  applyUsable<T extends ObjectLiteral>(disciplinesQb: SelectQueryBuilder<T>, alias: string, actor: ILessonActorModel): SelectQueryBuilder<T> {
    if (!actor.teacherId) {
      return disciplinesQb.andWhere('1 = 0');
    }
    const inTeachers = `EXISTS (SELECT 1 FROM discipline_teachers udt WHERE udt.discipline_id = ${alias}.id AND udt.teacher_id = :usableTeacherId)`;
    if (!actor.headOfDepartmentId) {
      return disciplinesQb.andWhere(inTeachers, { usableTeacherId: actor.teacherId, });
    }
    return disciplinesQb.andWhere(
      `(${inTeachers} OR ${alias}.department_id = :usableDepartmentId)`,
      { usableTeacherId: actor.teacherId, usableDepartmentId: actor.headOfDepartmentId, },
    );
  }

  /**
   * Linking materials to a discipline (and seeing its materials list): teachers of the discipline and the head of its department.
   * The same rule as canUseDiscipline, as a query condition on the given discipline alias.
   */
  applyMaterialsVisibility<T extends ObjectLiteral>(qb: SelectQueryBuilder<T>, disciplineAlias: string, actor: ILessonActorModel): SelectQueryBuilder<T> {
    return this.applyUsable(qb, disciplineAlias, actor);
  }
}
