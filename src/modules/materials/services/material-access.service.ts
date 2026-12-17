import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, ObjectLiteral, Repository, SelectQueryBuilder } from 'typeorm';
import { MaterialEntity } from '../entities/material.entity';
import { MaterialDisciplineEntity } from '../entities/material-discipline.entity';
import { MaterialLessonEntity } from '../entities/material-lesson.entity';
import { DisciplineEntity } from 'src/modules/disciplines/entities/discipline.entity';
import { LessonEntity } from 'src/modules/lesson/entities/lesson.entity';
import { MeetingEntity } from 'src/modules/meetings/entities/meeting.entity';
import { MeetingMaterialEntity } from 'src/modules/meetings/entities/meeting-material.entity';
import { LessonAccessService } from 'src/modules/lesson/services/lesson-access.service';
import { DisciplineAccessService } from 'src/modules/disciplines/services/discipline-access.service';
import { MeetingAccessService } from 'src/modules/meetings/services/meeting-access.service';
import { ILessonActorModel } from 'src/modules/lesson/models/lesson-actor.model';
import { IMaterialItemModel } from '../models/material-item.model';
import { IMaterialLinkModel } from '../models/material-link.model';
import { MaterialLinkType } from '../models/material-link-type.enum';
import type { IMaterialLinksRestriction } from './materials.service';
import { AppForbiddenException, AppNotFoundException } from 'src/shared/exceptions/app.exception';
import { ErrorCode } from 'src/shared/models/error-code.enum';

type TMaterialAuthor = Pick<MaterialEntity, 'createdByTeacherId'>;

interface IEditableTargets {
  disciplines: Set<string>;
  lessons: Set<string>;
  meetings: Set<string>;
}

/**
 * Materials in the teacher domain; teacher profiles only. A material is visible to its author and to teachers who can edit
 * a linked discipline or lesson or see a linked meeting; everyone else gets 404. Only the author edits and deletes it.
 * Linking needs the material visible and the right to edit the target; unlinking — the author or the right to edit the target.
 * The admin panel works without these rules.
 */
@Injectable()
export class MaterialAccessService {
  constructor(
    private readonly lessonAccessService: LessonAccessService,
    private readonly disciplineAccessService: DisciplineAccessService,
    private readonly meetingAccessService: MeetingAccessService,
    @InjectRepository(MaterialEntity)
    private materialsRepository: Repository<MaterialEntity>,
    @InjectRepository(DisciplineEntity)
    private disciplinesRepository: Repository<DisciplineEntity>,
    @InjectRepository(LessonEntity)
    private lessonsRepository: Repository<LessonEntity>,
    @InjectRepository(MeetingEntity)
    private meetingsRepository: Repository<MeetingEntity>,
  ) {}

  /** The visibility rule as one condition on the material alias; EXISTS only, so rows are not multiplied */
  applyVisibility<T extends ObjectLiteral>(materialsQb: SelectQueryBuilder<T>, alias: string, actor: ILessonActorModel): SelectQueryBuilder<T> {
    const { teacherId, } = actor;
    if (teacherId === null) {
      return materialsQb.andWhere('1 = 0');
    }
    const viaDisciplines = this.disciplineAccessService.applyMaterialsVisibility(
      materialsQb.subQuery()
        .select('1')
        .from(DisciplineEntity, 'vmdsc')
        .innerJoin(MaterialDisciplineEntity, 'vmdl', 'vmdl.discipline_id = vmdsc.id')
        .where(`vmdl.material_id = ${alias}.id`),
      'vmdsc',
      actor,
    );
    const viaLessons = this.lessonAccessService.applyEditable(
      materialsQb.subQuery()
        .select('1')
        .from(LessonEntity, 'ls')
        .innerJoin(MaterialLessonEntity, 'vmll', 'vmll.lesson_id = ls.id')
        .where(`vmll.material_id = ${alias}.id`),
      actor,
    );
    const viaMeetings = this.meetingAccessService.applyVisibility(
      materialsQb.subQuery()
        .select('1')
        .from(MeetingEntity, 'vmmtg')
        .innerJoin(MeetingMaterialEntity, 'vmml', 'vmml.meeting_id = vmmtg.id')
        .where(`vmml.material_id = ${alias}.id`),
      'vmmtg',
      actor,
    );
    return materialsQb.andWhere(new Brackets((visible) => {
      visible
        .where(`${alias}.created_by_teacher_id = :materialViewerTeacherId`, { materialViewerTeacherId: teacherId, })
        .orWhere(`EXISTS ${viaDisciplines.getQuery()}`)
        .orWhere(`EXISTS ${viaLessons.getQuery()}`)
        .orWhere(`EXISTS ${viaMeetings.getQuery()}`);
    }));
  }

  async canSee(actor: ILessonActorModel, materialId: string): Promise<boolean> {
    const materialsQb = this.materialsRepository.createQueryBuilder('mt').where('mt.id = :materialId', { materialId, });
    return await this.applyVisibility(materialsQb, 'mt', actor).getExists();
  }

  /** Links of visible materials the actor sees: lessons by the lesson visibility, meetings by the meeting visibility */
  linksRestriction(actor: ILessonActorModel): IMaterialLinksRestriction {
    return {
      lessons: (linksQb) => this.lessonAccessService.applyVisibility(linksQb, actor),
      meetings: (linksQb) => this.meetingAccessService.applyVisibility(linksQb, 'mtg', actor),
    };
  }

  assertIsTeacher(actor: ILessonActorModel): asserts actor is ILessonActorModel & { teacherId: string } {
    if (actor.teacherId === null) {
      throw new AppForbiddenException(ErrorCode.TeachersOnly, 'Only teachers can create materials');
    }
  }

  /** Only the author; callers check visibility first */
  canEdit(actor: ILessonActorModel, material: TMaterialAuthor): boolean {
    return actor.teacherId !== null && material.createdByTeacherId === actor.teacherId;
  }

  assertCanEdit(actor: ILessonActorModel, material: TMaterialAuthor): void {
    if (!this.canEdit(actor, material)) {
      throw new AppForbiddenException(ErrorCode.MaterialEditForbidden, 'Only the author of the material can change it');
    }
  }

  /**
   * Editing the target: a discipline — its teacher or the head of its department; a lesson — LessonAccessService.canEdit;
   * a meeting — its author.
   */
  async canEditTarget(actor: ILessonActorModel, { type, targetId, }: IMaterialLinkModel): Promise<boolean> {
    if (actor.teacherId === null) {
      return false;
    }
    const editable = await this.getEditableTargets(actor, {
      disciplines: type === MaterialLinkType.DISCIPLINE ? [targetId,] : [],
      lessons: type === MaterialLinkType.LESSON ? [targetId,] : [],
      meetings: type === MaterialLinkType.MEETING ? [targetId,] : [],
    });
    return editable.disciplines.has(targetId) || editable.lessons.has(targetId) || editable.meetings.has(targetId);
  }

  /**
   * Missing or hidden target → 404 of its kind (a discipline is "hidden" without the right to edit it), visible but not
   * editable → 403. Callers check that the material is visible first.
   */
  async assertCanLink(actor: ILessonActorModel, link: IMaterialLinkModel): Promise<void> {
    await this.assertCanSeeTarget(actor, link);
    if (!await this.canEditTarget(actor, link)) {
      throw this.linkForbidden();
    }
  }

  /** The author of a visible material, or whoever edits the target */
  async assertCanUnlink(actor: ILessonActorModel, material: TMaterialAuthor, link: IMaterialLinkModel): Promise<void> {
    if (!this.canEdit(actor, material) && !await this.canEditTarget(actor, link)) {
      throw this.linkForbidden();
    }
  }

  /** The materials list of a target: a discipline — with the right to edit it; a lesson or a meeting — when visible */
  async assertCanSeeTarget(actor: ILessonActorModel, { type, targetId, }: IMaterialLinkModel): Promise<void> {
    switch (type) {
      case MaterialLinkType.DISCIPLINE:
        if (!await this.canEditTarget(actor, { type, targetId, })) {
          throw new AppNotFoundException(ErrorCode.DisciplineNotFound, 'Discipline not found');
        }
        return;
      case MaterialLinkType.LESSON: {
        const lessonsQb = this.lessonsRepository.createQueryBuilder('ls').where('ls.id = :targetId', { targetId, });
        if (!await this.lessonAccessService.applyVisibility(lessonsQb, actor).getExists()) {
          throw new AppNotFoundException(ErrorCode.LessonNotFound, 'Lesson not found');
        }
        return;
      }
      case MaterialLinkType.MEETING: {
        const meetingsQb = this.meetingsRepository.createQueryBuilder('mtg').where('mtg.id = :targetId', { targetId, });
        if (!await this.meetingAccessService.applyVisibility(meetingsQb, 'mtg', actor).getExists()) {
          throw new AppNotFoundException(ErrorCode.MeetingNotFound, 'Meeting not found');
        }
        return;
      }
    }
  }

  /** `canEdit` — the author; `canUnlink` — the author or whoever edits the target; one query per link type for any number of items */
  async withFlags(actor: ILessonActorModel, items: IMaterialItemModel[]): Promise<IMaterialItemModel[]> {
    const editable = await this.getEditableTargets(actor, {
      disciplines: [...new Set(items.flatMap(({ links, }) => links.disciplines.map(({ id, }) => id))),],
      lessons: [...new Set(items.flatMap(({ links, }) => links.lessons.map(({ id, }) => id))),],
      meetings: [...new Set(items.flatMap(({ links, }) => links.meetings.map(({ id, }) => id))),],
    });
    return items.map((item) => {
      const isAuthor = this.canEdit(actor, item);
      const { disciplines, lessons, meetings, } = item.links;
      return {
        ...item,
        canEdit: isAuthor,
        links: {
          disciplines: disciplines.map((link) => ({ ...link, canUnlink: isAuthor || editable.disciplines.has(link.id), })),
          lessons: lessons.map((link) => ({ ...link, canUnlink: isAuthor || editable.lessons.has(link.id), })),
          meetings: meetings.map((link) => ({ ...link, canUnlink: isAuthor || editable.meetings.has(link.id), })),
        },
      };
    });
  }

  private async getEditableTargets(
    actor: ILessonActorModel,
    ids: { disciplines: string[]; lessons: string[]; meetings: string[] },
  ): Promise<IEditableTargets> {
    const { teacherId, } = actor;
    if (teacherId === null) {
      return { disciplines: new Set(), lessons: new Set(), meetings: new Set(), };
    }
    const none = Promise.resolve<{ id: string }[]>([]);
    const [disciplines, lessons, meetings,] = await Promise.all([
      ids.disciplines.length === 0
        ? none
        : this.disciplineAccessService.applyMaterialsVisibility(
          this.disciplinesRepository.createQueryBuilder('dsc').select('dsc.id', 'id').where({ id: In(ids.disciplines), }),
          'dsc',
          actor,
        ).getRawMany<{ id: string }>(),
      ids.lessons.length === 0
        ? none
        : this.lessonAccessService.applyEditable(
          this.lessonsRepository.createQueryBuilder('ls').select('ls.id', 'id').where({ id: In(ids.lessons), }),
          actor,
        ).getRawMany<{ id: string }>(),
      ids.meetings.length === 0
        ? none
        : this.meetingsRepository.find({ select: { id: true, }, where: { id: In(ids.meetings), createdByTeacherId: teacherId, }, }),
    ]);
    return {
      disciplines: new Set(disciplines.map(({ id, }) => id)),
      lessons: new Set(lessons.map(({ id, }) => id)),
      meetings: new Set(meetings.map(({ id, }) => id)),
    };
  }

  private linkForbidden(): AppForbiddenException {
    return new AppForbiddenException(
      ErrorCode.MaterialLinkForbidden,
      'Linking needs the right to edit the target; unlinking — that or authorship of the material',
    );
  }
}
