import { Injectable } from '@nestjs/common';
import { MeetingsService, TMaterialsRestriction, TMeetingsRestriction } from './meetings.service';
import { MeetingAccessService } from './meeting-access.service';
import { DisciplineAccessService } from 'src/modules/disciplines/services/discipline-access.service';
import { ILessonActorModel } from 'src/modules/lesson/models/lesson-actor.model';
import { IMeetingItemModel } from '../models/meeting-item.model';
import { IMeetingListItemModel } from '../models/meeting-list-item.model';
import { IEditMeetingModel } from '../models/edit-meeting.model';
import { IGetMeetingsFiltersModel, IGetMyMeetingsFiltersModel } from '../models/get-meetings-filters.model';
import { IGenericListPayloadResponse } from 'src/shared/models/generic-list-payload.response';

/**
 * Meetings in the teacher domain: a meeting the actor cannot see → 404, not the author → 403,
 * then the links (added materials must be visible to the actor) and the write.
 */
@Injectable()
export class ManagedMeetingsService {
  constructor(
    private readonly meetingsService: MeetingsService,
    private readonly meetingAccessService: MeetingAccessService,
    private readonly disciplineAccessService: DisciplineAccessService,
  ) {}

  async getMy(actor: ILessonActorModel, filters: IGetMyMeetingsFiltersModel): Promise<IMeetingListItemModel[]> {
    if (actor.teacherId === null) {
      return [];
    }
    const items = await this.meetingsService.getInPeriod(filters, this.visibility(actor));
    return items.map((item) => this.meetingAccessService.withFlags(actor, item));
  }

  async getCreated(actor: ILessonActorModel, filters: IGetMeetingsFiltersModel): Promise<IGenericListPayloadResponse<IMeetingListItemModel>> {
    const { teacherId, } = actor;
    if (teacherId === null) {
      return { items: [], meta: { count: 0, }, };
    }
    const { items, meta, } = await this.meetingsService.getPage(
      { page: filters.page, pageSize: filters.pageSize, search: filters.search, dateFrom: filters.dateFrom, dateTo: filters.dateTo, },
      (meetingsQb) => meetingsQb.andWhere('mtg.createdByTeacherId = :authorTeacherId', { authorTeacherId: teacherId, }),
    );
    return { items: items.map((item) => this.meetingAccessService.withFlags(actor, item)), meta, };
  }

  async getById(meetingId: string, actor: ILessonActorModel): Promise<IMeetingItemModel> {
    const item = await this.meetingsService.getById(meetingId, this.visibility(actor));
    return this.meetingAccessService.withFlags(actor, item);
  }

  async createMeeting(data: IEditMeetingModel, actor: ILessonActorModel): Promise<IMeetingItemModel> {
    this.meetingAccessService.assertCanCreate(actor);
    const item = await this.meetingsService.createMeeting(data, actor.teacherId, this.usableMaterials(actor));
    return this.meetingAccessService.withFlags(actor, item);
  }

  async editMeeting(meetingId: string, data: IEditMeetingModel, actor: ILessonActorModel): Promise<IMeetingItemModel> {
    await this.findEditable(meetingId, actor);
    const item = await this.meetingsService.editMeeting(meetingId, data, this.usableMaterials(actor));
    return this.meetingAccessService.withFlags(actor, item);
  }

  async deleteMeeting(meetingId: string, actor: ILessonActorModel): Promise<IMeetingItemModel> {
    await this.findEditable(meetingId, actor);
    const item = await this.meetingsService.deleteMeeting(meetingId);
    return this.meetingAccessService.withFlags(actor, item);
  }

  private async findEditable(meetingId: string, actor: ILessonActorModel): Promise<void> {
    const meeting = await this.meetingsService.findOrFail(meetingId, this.visibility(actor));
    this.meetingAccessService.assertCanEdit(actor, meeting);
  }

  private visibility(actor: ILessonActorModel): TMeetingsRestriction {
    return (meetingsQb) => this.meetingAccessService.applyVisibility(meetingsQb, 'mtg', actor);
  }

  private usableMaterials(actor: ILessonActorModel): TMaterialsRestriction {
    return (materialsQb, disciplineAlias) => this.disciplineAccessService.applyMaterialsVisibility(materialsQb, disciplineAlias, actor);
  }
}
