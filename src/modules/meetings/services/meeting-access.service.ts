import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, ObjectLiteral, Repository, SelectQueryBuilder } from 'typeorm';
import { MeetingEntity } from '../entities/meeting.entity';
import { IMeetingItemModel } from '../models/meeting-item.model';
import { ILessonActorModel } from 'src/modules/lesson/models/lesson-actor.model';
import { AppForbiddenException } from 'src/shared/exceptions/app.exception';
import { ErrorCode } from 'src/shared/models/error-code.enum';

type TMeetingAuthor = Pick<MeetingEntity, 'createdByTeacherId'>;

export interface IMeetingParticipants extends TMeetingAuthor {
  teacherIds: string[];
  departmentIds: string[];
}

/**
 * Meetings exist only for teacher profiles: the author, a participant teacher, or a teacher of a participant department
 * (the department is taken at read time). Everyone else gets 404. The admin panel works without these rules.
 */
@Injectable()
export class MeetingAccessService {
  constructor(
    @InjectRepository(MeetingEntity)
    private meetingsRepository: Repository<MeetingEntity>,
  ) {}

  canSee(actor: ILessonActorModel, meeting: IMeetingParticipants): boolean {
    if (actor.teacherId === null) {
      return false;
    }
    return meeting.createdByTeacherId === actor.teacherId
      || meeting.teacherIds.includes(actor.teacherId)
      || (actor.departmentId !== null && meeting.departmentIds.includes(actor.departmentId));
  }

  /** The canSee rule as one condition on the meeting alias; EXISTS, so rows are not multiplied */
  applyVisibility<T extends ObjectLiteral>(meetingsQb: SelectQueryBuilder<T>, alias: string, actor: ILessonActorModel): SelectQueryBuilder<T> {
    const { teacherId, departmentId, } = actor;
    if (teacherId === null) {
      return meetingsQb.andWhere('1 = 0');
    }
    return meetingsQb.andWhere(new Brackets((visible) => {
      visible
        .where(`${alias}.created_by_teacher_id = :meetingViewerTeacherId`, { meetingViewerTeacherId: teacherId, })
        .orWhere(
          `EXISTS (SELECT 1 FROM meeting_teachers vmt WHERE vmt.meeting_id = ${alias}.id AND vmt.teacher_id = :meetingViewerTeacherId)`,
          { meetingViewerTeacherId: teacherId, },
        );
      if (departmentId !== null) {
        visible.orWhere(
          `EXISTS (SELECT 1 FROM meeting_departments vmd WHERE vmd.meeting_id = ${alias}.id AND vmd.department_id = :meetingViewerDepartmentId)`,
          { meetingViewerDepartmentId: departmentId, },
        );
      }
    }));
  }

  /** Which of the given meetings the actor sees, in one query */
  async getVisibleIds(actor: ILessonActorModel, meetingIds: string[]): Promise<Set<string>> {
    if (meetingIds.length === 0 || actor.teacherId === null) {
      return new Set();
    }
    const meetingsQb = this.meetingsRepository
      .createQueryBuilder('mtg')
      .select('mtg.id', 'id')
      .where('mtg.id IN (:...visibleMeetingIds)', { visibleMeetingIds: meetingIds, });
    const rows = await this.applyVisibility(meetingsQb, 'mtg', actor).getRawMany<{ id: string }>();
    return new Set(rows.map(({ id, }) => id));
  }

  /** Any head of a department, with any departments and teachers */
  canCreate(actor: ILessonActorModel): boolean {
    return actor.teacherId !== null && actor.headOfDepartmentId !== null;
  }

  assertCanCreate(actor: ILessonActorModel): asserts actor is ILessonActorModel & { teacherId: string } {
    if (!this.canCreate(actor)) {
      throw new AppForbiddenException(ErrorCode.MeetingCreateForbidden, 'Only heads of departments can create meetings');
    }
  }

  /** Only the author, even after they stop heading a department; callers check visibility first */
  canEdit(actor: ILessonActorModel, meeting: TMeetingAuthor): boolean {
    return actor.teacherId !== null && meeting.createdByTeacherId === actor.teacherId;
  }

  assertCanEdit(actor: ILessonActorModel, meeting: TMeetingAuthor): void {
    if (!this.canEdit(actor, meeting)) {
      throw new AppForbiddenException(ErrorCode.MeetingEditForbidden, 'Only the author of the meeting can change it');
    }
  }

  withFlags<T extends IMeetingItemModel>(actor: ILessonActorModel, item: T): T {
    return { ...item, canEdit: this.canEdit(actor, item), };
  }
}
