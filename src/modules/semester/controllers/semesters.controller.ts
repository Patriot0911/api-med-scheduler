import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAccessGuard } from 'src/modules/auth/guards/access-refresh.guard';
import { PermissionsGuard } from 'src/modules/auth/guards/permission.guard';
import { Permissions } from 'src/modules/auth/decorator/roles.decorator';
import { Permission } from 'src/shared/models/permission.enum';
import { SemestersService } from '../services/semesters.service';
import { CreateSemesterRequestDto } from '../dto/create-semester-request.dto';
import { EditSemesterRequestDto } from '../dto/edit-semester-request.dto';
import { GetSemestersRequestDto } from '../dto/get-semesters-request.dto';
import { PreviewSemesterRequestDto } from '../dto/preview-semester-request.dto';
import { EditSemesterPeriodsRequestDto } from '../dto/edit-semester-periods-request.dto';
import { IGenericListPayloadResponse } from 'src/shared/models/generic-list-payload.response';
import { ISemesterItemModel } from '../models/semester-item.model';
import { ISemesterListItemModel } from '../models/semester-list-item.model';
import { ISemesterPreviewModel } from '../models/semester-preview.model';
import { ISemesterDeleteResultModel, ISemesterSaveResultModel } from '../models/semester-save-result.model';

/** Reading is open to anyone with a token, changes are admin-only */
@ApiTags('Semesters')
@Controller('api/semesters')
@ApiBearerAuth()
export class SemestersController {
  constructor(
    private readonly semestersService: SemestersService,
  ) {}

  @Get()
  @UseGuards(JwtAccessGuard)
  async getAllSemesters(@Query() params: GetSemestersRequestDto): Promise<IGenericListPayloadResponse<ISemesterListItemModel>> {
    return await this.semestersService.getAll(params);
  }

  @Get('current')
  @UseGuards(JwtAccessGuard)
  async getCurrentSemester(): Promise<ISemesterItemModel | null> {
    return await this.semestersService.getCurrent();
  }

  @Post('preview')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAccessGuard, PermissionsGuard)
  @Permissions(Permission.ADMIN)
  async previewSemester(@Body() data: PreviewSemesterRequestDto): Promise<ISemesterPreviewModel> {
    return await this.semestersService.preview(data);
  }

  @Put('periods')
  @UseGuards(JwtAccessGuard, PermissionsGuard)
  @Permissions(Permission.ADMIN)
  async editSemesterPeriods(@Body() data: EditSemesterPeriodsRequestDto): Promise<ISemesterItemModel[]> {
    return await this.semestersService.editPeriods(data);
  }

  @Get(':semesterId')
  @UseGuards(JwtAccessGuard)
  async getSemester(@Param('semesterId', ParseUUIDPipe) semesterId: string): Promise<ISemesterItemModel> {
    return await this.semestersService.getById(semesterId);
  }

  @Post()
  @UseGuards(JwtAccessGuard, PermissionsGuard)
  @Permissions(Permission.ADMIN)
  async createSemester(@Body() data: CreateSemesterRequestDto): Promise<ISemesterSaveResultModel> {
    return await this.semestersService.createSemester(data);
  }

  @Put(':semesterId')
  @UseGuards(JwtAccessGuard, PermissionsGuard)
  @Permissions(Permission.ADMIN)
  async editSemester(
    @Param('semesterId', ParseUUIDPipe) semesterId: string,
    @Body() data: EditSemesterRequestDto,
  ): Promise<ISemesterSaveResultModel> {
    return await this.semestersService.editSemester(data, semesterId);
  }

  @Delete(':semesterId')
  @UseGuards(JwtAccessGuard, PermissionsGuard)
  @Permissions(Permission.ADMIN)
  async deleteSemester(@Param('semesterId', ParseUUIDPipe) semesterId: string): Promise<ISemesterDeleteResultModel> {
    return await this.semestersService.deleteSemester(semesterId);
  }
}
