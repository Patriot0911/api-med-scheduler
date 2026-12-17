import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAccessGuard } from 'src/modules/auth/guards/access-refresh.guard';
import { LessonActor } from 'src/modules/lesson/decorators/lesson-actor.decorator';
import type { ILessonActorModel } from 'src/modules/lesson/models/lesson-actor.model';
import { IGenericListPayloadResponse } from 'src/shared/models/generic-list-payload.response';
import { ManagedMeetingsService } from '../services/managed-meetings.service';
import { EditMeetingRequestDto } from '../dto/edit-meeting-request.dto';
import { GetMyMeetingsRequestDto } from '../dto/get-my-meetings-request.dto';
import { GetMeetingsRequestDto } from '../dto/get-meetings-request.dto';
import { IMeetingItemModel } from '../models/meeting-item.model';
import { IMeetingListItemModel } from '../models/meeting-list-item.model';

/** Teacher domain: participants and the author see a meeting, heads create, the author edits; see MeetingAccessService */
@ApiTags('Meetings')
@Controller('api/meetings')
@ApiBearerAuth()
@UseGuards(JwtAccessGuard)
export class MeetingsController {
  constructor(
    private readonly managedMeetingsService: ManagedMeetingsService,
  ) {}

  @Get('my')
  async getMyMeetings(
    @Query() query: GetMyMeetingsRequestDto,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IMeetingListItemModel[]> {
    return await this.managedMeetingsService.getMy(actor, query);
  }

  @Get('created')
  async getCreatedMeetings(
    @Query() query: GetMeetingsRequestDto,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IGenericListPayloadResponse<IMeetingListItemModel>> {
    return await this.managedMeetingsService.getCreated(actor, query);
  }

  @Get(':meetingId')
  async getMeeting(
    @Param('meetingId', ParseUUIDPipe) meetingId: string,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IMeetingItemModel> {
    return await this.managedMeetingsService.getById(meetingId, actor);
  }

  @Post()
  async createMeeting(
    @Body() data: EditMeetingRequestDto,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IMeetingItemModel> {
    return await this.managedMeetingsService.createMeeting(data, actor);
  }

  @Put(':meetingId')
  async editMeeting(
    @Param('meetingId', ParseUUIDPipe) meetingId: string,
    @Body() data: EditMeetingRequestDto,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IMeetingItemModel> {
    return await this.managedMeetingsService.editMeeting(meetingId, data, actor);
  }

  @Delete(':meetingId')
  async deleteMeeting(
    @Param('meetingId', ParseUUIDPipe) meetingId: string,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IMeetingItemModel> {
    return await this.managedMeetingsService.deleteMeeting(meetingId, actor);
  }
}
