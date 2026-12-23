import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import { LessonTypeEntity } from '../entities/lesson-type.entity';
import { LessonEntity } from 'src/modules/lesson/entities/lesson.entity';
import { LessonTypesMapper } from '../mappers/lesson-types.mapper';
import { IGenericListPayloadResponse } from 'src/shared/models/generic-list-payload.response';
import { IGetLessonTypesFiltersModel } from '../models/get-lesson-types-filters.model';
import { ILessonTypeListItemModel } from '../models/lesson-type-list-item.model';
import { ILessonTypeItemModel } from '../models/lesson-type-item.model';
import { ILessonTypeDictionaryItem } from '../models/lesson-type-dictionary-item.model';
import { ICreateLessonTypeModel } from '../models/create-lesson-type.model';
import { IEditLessonTypeModel } from '../models/edit-lesson-type.model';
import { AppConflictException, AppNotFoundException } from 'src/shared/exceptions/app.exception';
import { ErrorCode } from 'src/shared/models/error-code.enum';
import { CacheService } from 'src/shared/cache/cache.service';
import { CACHE_KEYS, DICTIONARY_CACHE_TTL_MS } from 'src/shared/cache/cache-keys';

@Injectable()
export class LessonTypesService {
  constructor(
    private readonly lessonTypesMapper: LessonTypesMapper,
    @InjectRepository(LessonTypeEntity)
    private lessonTypesRepository: Repository<LessonTypeEntity>,
    @InjectRepository(LessonEntity)
    private lessonsRepository: Repository<LessonEntity>,
    private readonly cache: CacheService,
  ) {}

  async getLessonTypesDictionary(): Promise<ILessonTypeDictionaryItem[]> {
    return await this.cache.getOrSet(CACHE_KEYS.dictionaries.lessonTypes, async () => {
      const lessonTypes = await this.lessonTypesRepository.find({
        select: ['id', 'name',],
        order: { name: 'ASC', id: 'ASC', },
      });
      return lessonTypes.map((lessonType) => this.lessonTypesMapper.entityToDictionaryItem(lessonType));
    }, DICTIONARY_CACHE_TTL_MS);
  }

  async getAll({ page, pageSize, search, }: IGetLessonTypesFiltersModel): Promise<IGenericListPayloadResponse<ILessonTypeListItemModel>> {
    const lessonTypesQb = this.lessonTypesRepository
      .createQueryBuilder('lt')
      .orderBy('lt.name', 'ASC')
      .addOrderBy('lt.id', 'ASC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    if (search) {
      lessonTypesQb.andWhere('lt.name ILIKE :search', { search: `%${search}%`, });
    }

    const [lessonTypes, total,] = await lessonTypesQb.getManyAndCount();
    const lessonsCounts = await this.countLessons(lessonTypes.map((lessonType) => lessonType.id));

    return {
      items: lessonTypes.map(
        (lessonType) => this.lessonTypesMapper.entityToListItem(lessonType, lessonsCounts.get(lessonType.id) ?? 0),
      ),
      meta: { count: total, },
    };
  }

  async getById(lessonTypeId: string): Promise<ILessonTypeItemModel> {
    return this.lessonTypesMapper.entityToItem(await this.findOrFail(lessonTypeId));
  }

  async createLessonType(data: ICreateLessonTypeModel): Promise<ILessonTypeItemModel> {
    await this.checkNameIsFree(data.name);
    const createdLessonType = await this.lessonTypesRepository.save(
      this.lessonTypesRepository.create({ name: data.name, }),
    );
    await this.cache.delete(CACHE_KEYS.dictionaries.lessonTypes);
    return this.lessonTypesMapper.entityToItem(createdLessonType);
  }

  async editLessonType(lessonTypeId: string, data: IEditLessonTypeModel): Promise<boolean> {
    await this.findOrFail(lessonTypeId);
    await this.checkNameIsFree(data.name, lessonTypeId);
    const { affected, } = await this.lessonTypesRepository.update({ id: lessonTypeId, }, { name: data.name, });
    await this.cache.delete(CACHE_KEYS.dictionaries.lessonTypes);
    return !!affected;
  }

  /** A type in use is never deleted: lessons must always have a type (the FK is ON DELETE RESTRICT as well) */
  async deleteLessonType(lessonTypeId: string): Promise<ILessonTypeItemModel> {
    const lessonType = await this.findOrFail(lessonTypeId);
    const count = await this.lessonsRepository.count({ where: { lessonTypeId, }, });
    if (count > 0) {
      throw new AppConflictException(ErrorCode.LessonTypeInUse, 'The lesson type is used by lessons and cannot be deleted', { params: { count, }, });
    }
    await this.lessonTypesRepository.remove(lessonType);
    await this.cache.delete(CACHE_KEYS.dictionaries.lessonTypes);
    return this.lessonTypesMapper.entityToItem({ ...lessonType, id: lessonTypeId, });
  }

  private async findOrFail(lessonTypeId: string): Promise<LessonTypeEntity> {
    const lessonType = await this.lessonTypesRepository.findOne({ where: { id: lessonTypeId, }, });
    if (!lessonType) {
      throw new AppNotFoundException(ErrorCode.LessonTypeNotFound, 'Lesson type not found');
    }
    return lessonType;
  }

  private async countLessons(lessonTypeIds: string[]): Promise<Map<string, number>> {
    if (lessonTypeIds.length === 0) {
      return new Map();
    }
    const rows = await this.lessonsRepository
      .createQueryBuilder('ls')
      .select('ls.lessonTypeId', 'lessonTypeId')
      .addSelect('COUNT(*)::int', 'lessonsCount')
      .where('ls.lessonTypeId IN (:...lessonTypeIds)', { lessonTypeIds, })
      .groupBy('ls.lessonTypeId')
      .getRawMany<{ lessonTypeId: string; lessonsCount: number }>();
    return new Map(rows.map(({ lessonTypeId, lessonsCount, }) => [lessonTypeId, lessonsCount,]));
  }

  private async checkNameIsFree(name: string, excludeId?: string): Promise<void> {
    const existing = await this.lessonTypesRepository.findOne({
      where: excludeId ? { name, id: Not(excludeId), } : { name, },
    });
    if (existing) {
      throw new AppConflictException(ErrorCode.LessonTypeNameTaken, 'Lesson type with this name already exists', { field: 'name', });
    }
  }
}
