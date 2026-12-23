import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, Repository } from 'typeorm';
import { DepartmentEntity } from '../entities/department.entity';
import { DepartmentsMapper } from '../mappers/departments.mapper';
import { IGenericListPayloadResponse } from 'src/shared/models/generic-list-payload.response';
import { IDepartmentDictionaryItem } from '../models/department-dictionary-item.model';
import { IGetDepartmentsFiltersModel } from '../models/get-departments-filters.model';
import { IDepartmentListItemModel } from '../models/department-list-item.model';
import { IDepartmentItemModel } from '../models/department-item.model';
import { ICreateDepartmentModel } from '../models/create-department.model';
import { IEditDepartmentModel } from '../models/edit-department.model';
import { ISetDepartmentHeadModel } from '../models/set-department-head.model';
import { ISetDepartmentTeachersModel } from '../models/set-department-teachers.model';
import { TeacherEntity } from 'src/modules/users/entities/teacher.entity';
import { DisciplineEntity } from 'src/modules/disciplines/entities/discipline.entity';
import { AppBadRequestException, AppConflictException } from 'src/shared/exceptions/app.exception';
import { ErrorCode } from 'src/shared/models/error-code.enum';
import { CacheService } from 'src/shared/cache/cache.service';
import { CACHE_KEYS, DICTIONARY_CACHE_TTL_MS } from 'src/shared/cache/cache-keys';

@Injectable()
export class DepartmentsService {
  constructor(
    private readonly departmentsMapper: DepartmentsMapper,
    @InjectRepository(DepartmentEntity)
    private departmentsRepository: Repository<DepartmentEntity>,
    @InjectRepository(TeacherEntity)
    private teachersRepository: Repository<TeacherEntity>,
    @InjectRepository(DisciplineEntity)
    private disciplinesRepository: Repository<DisciplineEntity>,
    private readonly cache: CacheService,
  ) {}

  async getDepartmentsDictionary(): Promise<IDepartmentDictionaryItem[]> {
    return await this.cache.getOrSet(CACHE_KEYS.dictionaries.departments, async () => {
      const departments = await this.departmentsRepository.find({
        select: ['id', 'name',],
        order: { name: 'ASC', },
      });
      return departments.map(
        (d) => this.departmentsMapper.entityToDictionaryItem(d),
      );
    }, DICTIONARY_CACHE_TTL_MS);
  }

  async getAll(params: IGetDepartmentsFiltersModel): Promise<IGenericListPayloadResponse<IDepartmentListItemModel>> {
    const { page, pageSize, search, } = params;
    const depQb = this.departmentsRepository
      .createQueryBuilder('dep')
      .orderBy('dep.name', 'ASC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    if (search) {
      depQb.andWhere('dep.name ILIKE :search', { search: `%${search}%`, });
    }

    const [departmentsData, total,] = await depQb.getManyAndCount();

    return {
      items: departmentsData.map(
        (d) => this.departmentsMapper.entityToListItem(d),
      ),
      meta: { count: total, },
    };
  }

  async getById(departmentId: string): Promise<IDepartmentItemModel> {
    const department = await this.departmentsRepository.findOneOrFail({
      where: { id: departmentId, },
    });
    return this.departmentsMapper.entityToItem(department);
  }

  async createDepartment(data: ICreateDepartmentModel): Promise<IDepartmentItemModel> {
    await this.checkNameIsFree(data.name);
    const newDepartment = this.departmentsRepository.create({
      name: data.name,
    });
    const createdDepartment = await this.departmentsRepository.save(newDepartment);
    await this.cache.delete(CACHE_KEYS.dictionaries.departments);
    return this.departmentsMapper.entityToItem(createdDepartment);
  }

  async editDepartment(data: IEditDepartmentModel, departmentId: string): Promise<boolean> {
    await this.checkNameIsFree(data.name, departmentId);
    const updatedDepartment = await this.departmentsRepository.update(
      { id: departmentId, },
      { name: data.name, },
    );
    await this.cache.delete(CACHE_KEYS.dictionaries.departments, CACHE_KEYS.dictionaries.disciplines);
    return !!updatedDepartment.affected;
  }

  async setDepartmentHead(departmentId: string, data: ISetDepartmentHeadModel): Promise<IDepartmentItemModel> {
    const department = await this.departmentsRepository.findOneOrFail({
      where: { id: departmentId, },
    });

    if (data.teacherId) {
      const teacher = await this.teachersRepository.findOneOrFail({
        where: { id: data.teacherId, },
      });
      if (teacher.departmentId !== departmentId) {
        throw new AppBadRequestException(ErrorCode.DepartmentHeadNotMember, 'The head must be a teacher of this department', { field: 'teacherId', });
      }
    }

    department.headTeacherId = data.teacherId ?? null;
    const updatedDepartment = await this.departmentsRepository.save(department);
    return this.departmentsMapper.entityToItem(updatedDepartment);
  }

  async setDepartmentTeachers(departmentId: string, data: ISetDepartmentTeachersModel): Promise<IDepartmentItemModel> {
    const teacherIds = data.teacherIds;

    const result = await this.departmentsRepository.manager.transaction(async (manager) => {
      const departmentsRepository = manager.getRepository(DepartmentEntity);
      const teachersRepository = manager.getRepository(TeacherEntity);

      const department = await departmentsRepository.findOneOrFail({
        where: { id: departmentId, },
      });

      if (teacherIds.length) {
        const foundCount = await teachersRepository.count({
          where: { id: In(teacherIds), },
        });
        if (foundCount !== teacherIds.length) {
          throw new AppBadRequestException(ErrorCode.TeachersNotFound, 'Some teachers were not found', { field: 'teacherIds', });
        }

        // a head who moves to this department stops being the head of the previous one
        await departmentsRepository.update(
          { id: Not(departmentId), headTeacherId: In(teacherIds), },
          { headTeacherId: null, },
        );
      }

      // teachers missing from the list leave the department
      await teachersRepository.update(
        teacherIds.length
          ? { departmentId, id: Not(In(teacherIds)), }
          : { departmentId, },
        { departmentId: null, },
      );

      if (teacherIds.length) {
        await teachersRepository.update(
          { id: In(teacherIds), },
          { departmentId, },
        );
      }

      if (department.headTeacherId && !teacherIds.includes(department.headTeacherId)) {
        department.headTeacherId = null;
        await departmentsRepository.save(department);
      }

      return this.departmentsMapper.entityToItem(department);
    });
    await this.cache.delete(CACHE_KEYS.dictionaries.teachers);
    return result;
  }

  async deleteDepartment(departmentId: string): Promise<IDepartmentItemModel> {
    const departmentData = await this.departmentsRepository.findOneOrFail({
      where: { id: departmentId, },
    });
    const disciplinesCount = await this.disciplinesRepository.countBy({ departmentId, });
    if (disciplinesCount > 0) {
      throw new AppConflictException(
        ErrorCode.DepartmentHasDisciplines,
        'The department has disciplines; delete them first',
        { params: { count: disciplinesCount, }, },
      );
    }
    // Teachers of this department are detached automatically (FK is ON DELETE SET NULL).
    const removedDepartment = await this.departmentsRepository.remove(departmentData);
    await this.cache.delete(CACHE_KEYS.dictionaries.departments, CACHE_KEYS.dictionaries.teachers);
    return this.departmentsMapper.entityToItem({ ...removedDepartment, id: departmentId, });
  }

  private async checkNameIsFree(name: string, excludeId?: string): Promise<void> {
    const existing = await this.departmentsRepository.findOne({
      where: excludeId ? { name, id: Not(excludeId), } : { name, },
    });
    if (existing) {
      throw new AppConflictException(ErrorCode.DepartmentNameTaken, 'Department with this name already exists', { field: 'name', });
    }
  }
}
