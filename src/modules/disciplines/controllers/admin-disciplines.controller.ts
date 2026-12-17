import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAccessGuard } from 'src/modules/auth/guards/access-refresh.guard';
import { PermissionsGuard } from 'src/modules/auth/guards/permission.guard';
import { Permissions } from 'src/modules/auth/decorator/roles.decorator';
import { Permission } from 'src/shared/models/permission.enum';
import { IGenericListPayloadResponse } from 'src/shared/models/generic-list-payload.response';
import { DisciplinesService } from '../services/disciplines.service';
import { GetAdminDisciplinesRequestDto } from '../dto/get-admin-disciplines-request.dto';
import { CreateAdminDisciplineRequestDto } from '../dto/create-admin-discipline-request.dto';
import { EditDisciplineRequestDto } from '../dto/edit-discipline-request.dto';
import { SetDisciplineTeachersRequestDto } from '../dto/set-discipline-teachers-request.dto';
import { IDisciplineListItemModel } from '../models/discipline-list-item.model';
import { IDisciplineItemModel } from '../models/discipline-item.model';

/** Admin panel: every discipline, without the teacher-domain rules */
@ApiTags('Admin: Disciplines')
@Controller('api/admin/disciplines')
@ApiBearerAuth()
@UseGuards(JwtAccessGuard, PermissionsGuard)
export class AdminDisciplinesController {
  constructor(
    private readonly disciplinesService: DisciplinesService,
  ) {}

  @Get()
  @Permissions(Permission.READ_DISCIPLINES, Permission.MANAGE_DISCIPLINES)
  async getDisciplines(@Query() query: GetAdminDisciplinesRequestDto): Promise<IGenericListPayloadResponse<IDisciplineListItemModel>> {
    return await this.disciplinesService.getAll(query);
  }

  @Get(':disciplineId')
  @Permissions(Permission.READ_DISCIPLINES, Permission.MANAGE_DISCIPLINES)
  async getDiscipline(@Param('disciplineId', ParseUUIDPipe) disciplineId: string): Promise<IDisciplineItemModel> {
    return await this.disciplinesService.getById(disciplineId);
  }

  @Post()
  @Permissions(Permission.MANAGE_DISCIPLINES)
  async createDiscipline(@Body() { departmentId, ...data }: CreateAdminDisciplineRequestDto): Promise<IDisciplineItemModel> {
    return await this.disciplinesService.createDiscipline(data, departmentId, null);
  }

  @Put(':disciplineId')
  @Permissions(Permission.MANAGE_DISCIPLINES)
  async renameDiscipline(
    @Param('disciplineId', ParseUUIDPipe) disciplineId: string,
    @Body() data: EditDisciplineRequestDto,
  ): Promise<IDisciplineItemModel> {
    return await this.disciplinesService.renameDiscipline(disciplineId, data);
  }

  @Put(':disciplineId/teachers')
  @Permissions(Permission.MANAGE_DISCIPLINES)
  async setDisciplineTeachers(
    @Param('disciplineId', ParseUUIDPipe) disciplineId: string,
    @Body() { teacherIds, }: SetDisciplineTeachersRequestDto,
  ): Promise<IDisciplineItemModel> {
    return await this.disciplinesService.setDisciplineTeachers(disciplineId, teacherIds);
  }

  @Delete(':disciplineId')
  @Permissions(Permission.MANAGE_DISCIPLINES)
  async deleteDiscipline(@Param('disciplineId', ParseUUIDPipe) disciplineId: string): Promise<IDisciplineItemModel> {
    return await this.disciplinesService.deleteDiscipline(disciplineId);
  }
}
