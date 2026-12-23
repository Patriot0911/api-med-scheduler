import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Not, Repository, SelectQueryBuilder } from 'typeorm';
import { DisciplineEntity } from '../entities/discipline.entity';
import { DisciplineTeacherEntity } from '../entities/discipline-teacher.entity';
import { MaterialDisciplineEntity } from 'src/modules/materials/entities/material-discipline.entity';
import { LessonEntity } from 'src/modules/lesson/entities/lesson.entity';
import { TeacherEntity } from 'src/modules/users/entities/teacher.entity';
import { DepartmentEntity } from 'src/modules/departments/entities/department.entity';
import { DisciplinesMapper } from '../mappers/disciplines.mapper';
import { IGenericListPayloadResponse } from 'src/shared/models/generic-list-payload.response';
import { IGetAdminDisciplinesFiltersModel } from '../models/get-disciplines-filters.model';
import { IDisciplineListItemModel } from '../models/discipline-list-item.model';
import { IDisciplineItemModel } from '../models/discipline-item.model';
import { IDisciplineDictionaryItem } from '../models/discipline-dictionary-item.model';
import { IDisciplineTeacherModel } from '../models/discipline-teacher.model';
import { IMyDisciplineItemModel } from '../models/my-discipline-item.model';
import { ICreateDisciplineModel } from '../models/create-discipline.model';
import { IEditDisciplineModel } from '../models/edit-discipline.model';
import { AppBadRequestException, AppConflictException, AppNotFoundException } from 'src/shared/exceptions/app.exception';
import { ErrorCode } from 'src/shared/models/error-code.enum';
import { CacheService } from 'src/shared/cache/cache.service';
import { CACHE_KEYS, DICTIONARY_CACHE_TTL_MS } from 'src/shared/cache/cache-keys';

export type TDisciplinesRestriction = (disciplinesQb: SelectQueryBuilder<DisciplineEntity>) => void;

/**
 * Disciplines without any access restrictions: used as is by the admin endpoints and behind DisciplineAccessService
 * by the teacher domain. Items come with `canEdit` true; the teacher domain recomputes it.
 */
@Injectable()
export class DisciplinesService {
  constructor(
    private readonly disciplinesMapper: DisciplinesMapper,
    @InjectRepository(DisciplineEntity)
    private disciplinesRepository: Repository<DisciplineEntity>,
    @InjectRepository(DisciplineTeacherEntity)
    private disciplineTeachersRepository: Repository<DisciplineTeacherEntity>,
    @InjectRepository(LessonEntity)
    private lessonsRepository: Repository<LessonEntity>,
    @InjectRepository(MaterialDisciplineEntity)
    private materialLinksRepository: Repository<MaterialDisciplineEntity>,
    private readonly cache: CacheService,
  ) {}

  /** Only the unrestricted list is cached: a restriction depends on the caller */
  async getDictionary(restrict?: TDisciplinesRestriction): Promise<IDisciplineDictionaryItem[]> {
    if (!restrict) {
      return await this.cache.getOrSet(CACHE_KEYS.dictionaries.disciplines, () => this.queryDictionary(), DICTIONARY_CACHE_TTL_MS);
    }
    return await this.queryDictionary(restrict);
  }

  private async queryDictionary(restrict?: TDisciplinesRestriction): Promise<IDisciplineDictionaryItem[]> {
    const disciplinesQb = this.disciplinesRepository
      .createQueryBuilder('dsc')
      .innerJoin('dsc.department', 'dep')
      .select(['dsc.id', 'dsc.name', 'dsc.departmentId', 'dep.id', 'dep.name',])
      .orderBy('dsc.name', 'ASC')
      .addOrderBy('dep.name', 'ASC')
      .addOrderBy('dsc.id', 'ASC');
    restrict?.(disciplinesQb);
    const disciplines = await disciplinesQb.getMany();
    return disciplines.map((discipline) => this.disciplinesMapper.entityToDictionaryItem(discipline));
  }

  async getAll(
    { page, pageSize, search, departmentIds, }: IGetAdminDisciplinesFiltersModel,
  ): Promise<IGenericListPayloadResponse<IDisciplineListItemModel>> {
    const disciplinesQb = this.disciplinesRepository
      .createQueryBuilder('dsc')
      .innerJoinAndSelect('dsc.department', 'dep')
      .leftJoinAndSelect('dsc.createdByTeacher', 'creator')
      .leftJoinAndSelect('creator.user', 'creatorUser')
      .orderBy('dsc.name', 'ASC')
      .addOrderBy('dep.name', 'ASC')
      .addOrderBy('dsc.id', 'ASC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    if (search) {
      disciplinesQb.andWhere('dsc.name ILIKE :search', { search: `%${search}%`, });
    }
    if (departmentIds?.length) {
      disciplinesQb.andWhere('dsc.departmentId IN (:...departmentIds)', { departmentIds, });
    }

    const [disciplines, total,] = await disciplinesQb.getManyAndCount();
    const ids = disciplines.map((discipline) => discipline.id);
    const [teachers, lessonsCounts, materialsCounts,] = await Promise.all([
      this.getTeachers(ids),
      this.countLessons(ids),
      this.countMaterials(ids),
    ]);

    return {
      items: disciplines.map((discipline) => this.disciplinesMapper.entityToListItem(
        discipline,
        teachers.get(discipline.id) ?? [],
        lessonsCounts.get(discipline.id) ?? 0,
        materialsCounts.get(discipline.id) ?? 0,
      )),
      meta: { count: total, },
    };
  }

  async getById(disciplineId: string): Promise<IDisciplineItemModel> {
    const discipline = await this.disciplinesRepository.findOne({
      where: { id: disciplineId, },
      relations: { department: true, createdByTeacher: { user: true, }, },
    });
    if (!discipline) {
      throw this.notFound();
    }
    const ids = [disciplineId,];
    const [teachers, lessonsCounts, materialsCounts,] = await Promise.all([
      this.getTeachers(ids),
      this.countLessons(ids),
      this.countMaterials(ids),
    ]);
    return this.disciplinesMapper.entityToItem(
      discipline,
      teachers.get(disciplineId) ?? [],
      lessonsCounts.get(disciplineId) ?? 0,
      materialsCounts.get(disciplineId) ?? 0,
    );
  }

  async getByTeacher(teacherId: string): Promise<IMyDisciplineItemModel[]> {
    const disciplines = await this.disciplinesRepository
      .createQueryBuilder('dsc')
      .innerJoin('dsc.department', 'dep')
      .innerJoin('dsc.disciplineTeachers', 'dt', 'dt.teacherId = :teacherId', { teacherId, })
      .select(['dsc.id', 'dsc.name', 'dsc.departmentId', 'dep.id', 'dep.name',])
      .orderBy('dsc.name', 'ASC')
      .addOrderBy('dep.name', 'ASC')
      .addOrderBy('dsc.id', 'ASC')
      .getMany();
    const materialsCounts = await this.countMaterials(disciplines.map((discipline) => discipline.id));
    return disciplines.map((discipline) => this.disciplinesMapper.entityToMyItem(discipline, materialsCounts.get(discipline.id) ?? 0));
  }

  async findOrFail(disciplineId: string): Promise<DisciplineEntity> {
    const discipline = await this.disciplinesRepository.findOne({ where: { id: disciplineId, }, });
    if (!discipline) {
      throw this.notFound();
    }
    return discipline;
  }

  async createDiscipline(
    { name, teacherIds = [], }: ICreateDisciplineModel,
    departmentId: string,
    createdByTeacherId: string | null,
  ): Promise<IDisciplineItemModel> {
    if (!await this.disciplinesRepository.manager.existsBy(DepartmentEntity, { id: departmentId, })) {
      throw new AppBadRequestException(ErrorCode.DepartmentsNotFound, 'The department does not exist', { field: 'departmentId', });
    }
    await this.checkNameIsFree(departmentId, name);
    const disciplineId = await this.disciplinesRepository.manager.transaction(async (manager) => {
      await this.assertTeachersExist(manager, teacherIds);
      const created = await manager.save(manager.create(DisciplineEntity, { name, departmentId, createdByTeacherId, }));
      await this.insertTeachers(manager, created.id, teacherIds);
      return created.id;
    });
    await this.cache.delete(CACHE_KEYS.dictionaries.disciplines);
    return await this.getById(disciplineId);
  }

  async renameDiscipline(disciplineId: string, { name, }: IEditDisciplineModel): Promise<IDisciplineItemModel> {
    const { departmentId, } = await this.findOrFail(disciplineId);
    await this.checkNameIsFree(departmentId, name, disciplineId);
    await this.disciplinesRepository.update({ id: disciplineId, }, { name, });
    await this.cache.delete(CACHE_KEYS.dictionaries.disciplines);
    return await this.getById(disciplineId);
  }

  /** The full list of teachers replaces the current one */
  async setDisciplineTeachers(disciplineId: string, teacherIds: string[]): Promise<IDisciplineItemModel> {
    await this.findOrFail(disciplineId);
    await this.disciplinesRepository.manager.transaction(async (manager) => {
      await this.assertTeachersExist(manager, teacherIds);
      await manager.delete(DisciplineTeacherEntity, { disciplineId, });
      await this.insertTeachers(manager, disciplineId, teacherIds);
    });
    return await this.getById(disciplineId);
  }

  /** Lessons of the discipline stay, without it (ON DELETE SET NULL); materials stay, only their links go (ON DELETE CASCADE) */
  async deleteDiscipline(disciplineId: string): Promise<IDisciplineItemModel> {
    const item = await this.getById(disciplineId);
    await this.disciplinesRepository.delete({ id: disciplineId, });
    await this.cache.delete(CACHE_KEYS.dictionaries.disciplines);
    return item;
  }

  private async getTeachers(disciplineIds: string[]): Promise<Map<string, IDisciplineTeacherModel[]>> {
    const result = new Map<string, IDisciplineTeacherModel[]>();
    if (disciplineIds.length === 0) {
      return result;
    }
    const rows = await this.disciplineTeachersRepository
      .createQueryBuilder('dt')
      .innerJoinAndSelect('dt.teacher', 't')
      .innerJoinAndSelect('t.user', 'u')
      .leftJoinAndSelect('t.department', 'd')
      .where('dt.disciplineId IN (:...disciplineIds)', { disciplineIds, })
      .orderBy('u.fullName', 'ASC')
      .addOrderBy('t.id', 'ASC')
      .getMany();
    for (const row of rows) {
      const teachers = result.get(row.disciplineId) ?? [];
      teachers.push(this.disciplinesMapper.disciplineTeacherToModel(row));
      result.set(row.disciplineId, teachers);
    }
    return result;
  }

  private async countLessons(disciplineIds: string[]): Promise<Map<string, number>> {
    if (disciplineIds.length === 0) {
      return new Map();
    }
    const rows = await this.lessonsRepository
      .createQueryBuilder('ls')
      .select('ls.disciplineId', 'disciplineId')
      .addSelect('COUNT(*)::int', 'lessonsCount')
      .where('ls.disciplineId IN (:...disciplineIds)', { disciplineIds, })
      .groupBy('ls.disciplineId')
      .getRawMany<{ disciplineId: string; lessonsCount: number }>();
    return new Map(rows.map(({ disciplineId, lessonsCount, }) => [disciplineId, lessonsCount,]));
  }

  private async countMaterials(disciplineIds: string[]): Promise<Map<string, number>> {
    if (disciplineIds.length === 0) {
      return new Map();
    }
    const rows = await this.materialLinksRepository
      .createQueryBuilder('mdl')
      .select('mdl.disciplineId', 'disciplineId')
      .addSelect('COUNT(*)::int', 'materialsCount')
      .where('mdl.disciplineId IN (:...disciplineIds)', { disciplineIds, })
      .groupBy('mdl.disciplineId')
      .getRawMany<{ disciplineId: string; materialsCount: number }>();
    return new Map(rows.map(({ disciplineId, materialsCount, }) => [disciplineId, materialsCount,]));
  }

  private async assertTeachersExist(manager: EntityManager, teacherIds: string[]): Promise<void> {
    if (teacherIds.length > 0 && await manager.count(TeacherEntity, { where: { id: In(teacherIds), }, }) !== teacherIds.length) {
      throw new AppBadRequestException(ErrorCode.TeachersNotFound, 'Some of the discipline teachers do not exist', { field: 'teacherIds', });
    }
  }

  private async insertTeachers(manager: EntityManager, disciplineId: string, teacherIds: string[]): Promise<void> {
    if (teacherIds.length > 0) {
      await manager.insert(DisciplineTeacherEntity, teacherIds.map((teacherId) => ({ disciplineId, teacherId, })));
    }
  }

  private async checkNameIsFree(departmentId: string, name: string, excludeId?: string): Promise<void> {
    const existing = await this.disciplinesRepository.existsBy(
      excludeId ? { departmentId, name, id: Not(excludeId), } : { departmentId, name, },
    );
    if (existing) {
      throw new AppConflictException(ErrorCode.DisciplineNameTaken, 'The department already has a discipline with this name', { field: 'name', });
    }
  }

  private notFound(): AppNotFoundException {
    return new AppNotFoundException(ErrorCode.DisciplineNotFound, 'Discipline not found');
  }
}
