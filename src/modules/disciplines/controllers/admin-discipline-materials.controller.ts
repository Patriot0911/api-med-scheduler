import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAccessGuard } from 'src/modules/auth/guards/access-refresh.guard';
import { PermissionsGuard } from 'src/modules/auth/guards/permission.guard';
import { Permissions } from 'src/modules/auth/decorator/roles.decorator';
import { CurrentUser } from 'src/modules/auth/decorator/current-user.decorator';
import type { IAccessTokenPayload } from 'src/modules/auth/models/access-token-payload.model';
import { Permission } from 'src/shared/models/permission.enum';
import { DisciplineMaterialsService } from '../services/discipline-materials.service';
import { EditMaterialRequestDto } from '../dto/edit-material-request.dto';
import { IMaterialItemModel } from '../models/material-item.model';

/** Admin panel: materials of any discipline, without the teacher-domain rules */
@ApiTags('Admin: Discipline materials')
@Controller('api/admin/disciplines/:disciplineId/materials')
@ApiBearerAuth()
@UseGuards(JwtAccessGuard, PermissionsGuard)
export class AdminDisciplineMaterialsController {
  constructor(
    private readonly materialsService: DisciplineMaterialsService,
  ) {}

  @Get()
  @Permissions(Permission.READ_DISCIPLINES, Permission.MANAGE_DISCIPLINES)
  async getMaterials(
    @Param('disciplineId', ParseUUIDPipe) disciplineId: string,
    @CurrentUser() { permissions, }: IAccessTokenPayload,
  ): Promise<IMaterialItemModel[]> {
    return await this.materialsService.getAllAsAdmin(disciplineId, permissions);
  }

  @Post()
  @Permissions(Permission.MANAGE_DISCIPLINES)
  async createMaterial(
    @Param('disciplineId', ParseUUIDPipe) disciplineId: string,
    @Body() data: EditMaterialRequestDto,
  ): Promise<IMaterialItemModel> {
    return await this.materialsService.createMaterial(disciplineId, data, null);
  }

  @Put(':materialId')
  @Permissions(Permission.MANAGE_DISCIPLINES)
  async editMaterial(
    @Param('disciplineId', ParseUUIDPipe) disciplineId: string,
    @Param('materialId', ParseUUIDPipe) materialId: string,
    @Body() data: EditMaterialRequestDto,
  ): Promise<IMaterialItemModel> {
    return await this.materialsService.editMaterial(disciplineId, materialId, data);
  }

  @Delete(':materialId')
  @Permissions(Permission.MANAGE_DISCIPLINES)
  async deleteMaterial(
    @Param('disciplineId', ParseUUIDPipe) disciplineId: string,
    @Param('materialId', ParseUUIDPipe) materialId: string,
  ): Promise<IMaterialItemModel> {
    return await this.materialsService.deleteMaterial(disciplineId, materialId);
  }
}
