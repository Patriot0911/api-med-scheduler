import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAccessGuard } from 'src/modules/auth/guards/access-refresh.guard';
import { PermissionsGuard } from 'src/modules/auth/guards/permission.guard';
import { Permissions } from 'src/modules/auth/decorator/roles.decorator';
import { Permission } from 'src/shared/models/permission.enum';
import { IGenericListPayloadResponse } from 'src/shared/models/generic-list-payload.response';
import { LessonTypesService } from '../services/lesson-types.service';
import { GetLessonTypesRequestDto } from '../dto/get-lesson-types-request.dto';
import { CreateLessonTypeRequestDto } from '../dto/create-lesson-type-request.dto';
import { EditLessonTypeRequestDto } from '../dto/edit-lesson-type-request.dto';
import { ILessonTypeListItemModel } from '../models/lesson-type-list-item.model';
import { ILessonTypeItemModel } from '../models/lesson-type-item.model';

@ApiTags('Lesson types')
@Controller('api/lesson-types')
export class LessonTypesController {
  constructor(
    private readonly lessonTypesService: LessonTypesService,
  ) {}

  @Get()
  @ApiBearerAuth()
  @UseGuards(JwtAccessGuard, PermissionsGuard)
  @Permissions(Permission.READ_LESSON_TYPES, Permission.MANAGE_LESSON_TYPES)
  async getAllLessonTypes(@Query() params: GetLessonTypesRequestDto): Promise<IGenericListPayloadResponse<ILessonTypeListItemModel>> {
    return await this.lessonTypesService.getAll(params);
  }

  @Get(':lessonTypeId')
  @ApiBearerAuth()
  @UseGuards(JwtAccessGuard, PermissionsGuard)
  @Permissions(Permission.READ_LESSON_TYPES, Permission.MANAGE_LESSON_TYPES)
  async getLessonType(@Param('lessonTypeId', ParseUUIDPipe) lessonTypeId: string): Promise<ILessonTypeItemModel> {
    return await this.lessonTypesService.getById(lessonTypeId);
  }

  @Post()
  @ApiBearerAuth()
  @UseGuards(JwtAccessGuard, PermissionsGuard)
  @Permissions(Permission.MANAGE_LESSON_TYPES)
  async createLessonType(@Body() data: CreateLessonTypeRequestDto): Promise<ILessonTypeItemModel> {
    return await this.lessonTypesService.createLessonType(data);
  }

  @Put(':lessonTypeId')
  @ApiBearerAuth()
  @UseGuards(JwtAccessGuard, PermissionsGuard)
  @Permissions(Permission.MANAGE_LESSON_TYPES)
  async editLessonType(
    @Param('lessonTypeId', ParseUUIDPipe) lessonTypeId: string,
    @Body() data: EditLessonTypeRequestDto,
  ): Promise<boolean> {
    return await this.lessonTypesService.editLessonType(lessonTypeId, data);
  }

  @Delete(':lessonTypeId')
  @ApiBearerAuth()
  @UseGuards(JwtAccessGuard, PermissionsGuard)
  @Permissions(Permission.MANAGE_LESSON_TYPES)
  async deleteLessonType(@Param('lessonTypeId', ParseUUIDPipe) lessonTypeId: string): Promise<ILessonTypeItemModel> {
    return await this.lessonTypesService.deleteLessonType(lessonTypeId);
  }
}
