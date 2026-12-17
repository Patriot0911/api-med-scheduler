import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAccessGuard } from 'src/modules/auth/guards/access-refresh.guard';
import { PermissionsGuard } from 'src/modules/auth/guards/permission.guard';
import { Permissions } from 'src/modules/auth/decorator/roles.decorator';
import { CurrentUser } from 'src/modules/auth/decorator/current-user.decorator';
import type { IAccessTokenPayload } from 'src/modules/auth/models/access-token-payload.model';
import { Permission } from 'src/shared/models/permission.enum';
import { IGenericListPayloadResponse } from 'src/shared/models/generic-list-payload.response';
import { MeetingsService } from '../services/meetings.service';
import { EditMeetingRequestDto } from '../dto/edit-meeting-request.dto';
import { GetAdminMeetingsRequestDto } from '../dto/get-admin-meetings-request.dto';
import { IMeetingItemModel } from '../models/meeting-item.model';
import { IMeetingListItemModel } from '../models/meeting-list-item.model';

/** Admin panel: any meetings, without the teacher-domain rules */
@ApiTags('Admin: Meetings')
@Controller('api/admin/meetings')
@ApiBearerAuth()
@UseGuards(JwtAccessGuard, PermissionsGuard)
export class AdminMeetingsController {
  constructor(
    private readonly meetingsService: MeetingsService,
  ) {}

  @Get()
  @Permissions(Permission.READ_MEETINGS, Permission.MANAGE_MEETINGS)
  async getMeetings(
    @Query() query: GetAdminMeetingsRequestDto,
    @CurrentUser() { permissions, }: IAccessTokenPayload,
  ): Promise<IGenericListPayloadResponse<IMeetingListItemModel>> {
    return await this.meetingsService.getPageAsAdmin(query, permissions);
  }

  @Get(':meetingId')
  @Permissions(Permission.READ_MEETINGS, Permission.MANAGE_MEETINGS)
  async getMeeting(
    @Param('meetingId', ParseUUIDPipe) meetingId: string,
    @CurrentUser() { permissions, }: IAccessTokenPayload,
  ): Promise<IMeetingItemModel> {
    return await this.meetingsService.getByIdAsAdmin(meetingId, permissions);
  }

  @Post()
  @Permissions(Permission.MANAGE_MEETINGS)
  async createMeeting(@Body() data: EditMeetingRequestDto): Promise<IMeetingItemModel> {
    return await this.meetingsService.createMeeting(data, null);
  }

  @Put(':meetingId')
  @Permissions(Permission.MANAGE_MEETINGS)
  async editMeeting(
    @Param('meetingId', ParseUUIDPipe) meetingId: string,
    @Body() data: EditMeetingRequestDto,
  ): Promise<IMeetingItemModel> {
    return await this.meetingsService.editMeeting(meetingId, data);
  }

  @Delete(':meetingId')
  @Permissions(Permission.MANAGE_MEETINGS)
  async deleteMeeting(@Param('meetingId', ParseUUIDPipe) meetingId: string): Promise<IMeetingItemModel> {
    return await this.meetingsService.deleteMeeting(meetingId);
  }
}
