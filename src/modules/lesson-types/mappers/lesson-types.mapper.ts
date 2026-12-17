import { Injectable } from '@nestjs/common';
import { LessonTypeEntity } from '../entities/lesson-type.entity';
import { ILessonTypeItemModel } from '../models/lesson-type-item.model';
import { ILessonTypeListItemModel } from '../models/lesson-type-list-item.model';
import { ILessonTypeDictionaryItem } from '../models/lesson-type-dictionary-item.model';

@Injectable()
export class LessonTypesMapper {
  entityToItem(entity: LessonTypeEntity): ILessonTypeItemModel {
    const { id, name, } = entity;
    return { id, name, };
  }

  entityToListItem(entity: LessonTypeEntity, lessonsCount: number): ILessonTypeListItemModel {
    return { ...this.entityToItem(entity), lessonsCount, };
  }

  entityToDictionaryItem(entity: LessonTypeEntity): ILessonTypeDictionaryItem {
    const { id, name, } = entity;
    return { id, name, };
  }
}
