import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAccessGuard } from 'src/modules/auth/guards/access-refresh.guard';
import { PermissionsGuard } from 'src/modules/auth/guards/permission.guard';
import { Permissions } from 'src/modules/auth/decorator/roles.decorator';
import { CurrentUser } from 'src/modules/auth/decorator/current-user.decorator';
import type { IAccessTokenPayload } from 'src/modules/auth/models/access-token-payload.model';
import { Permission } from 'src/shared/models/permission.enum';
import { IGenericListPayloadResponse } from 'src/shared/models/generic-list-payload.response';
import { MaterialsService } from '../services/materials.service';
import { GetAdminMaterialsRequestDto } from '../dto/get-admin-materials-request.dto';
import { CreateMaterialRequestDto } from '../dto/create-material-request.dto';
import { EditMaterialRequestDto } from '../dto/edit-material-request.dto';
import { MaterialLinkParamsDto, MaterialLinkRequestDto } from '../dto/material-link-request.dto';
import { IMaterialItemModel } from '../models/material-item.model';

/** Admin panel: any materials and links, without the teacher-domain rules; changes need manage_materials, so items keep `canEdit` true */
@ApiTags('Admin: Materials')
@Controller('api/admin/materials')
@ApiBearerAuth()
@UseGuards(JwtAccessGuard, PermissionsGuard)
export class AdminMaterialsController {
  constructor(
    private readonly materialsService: MaterialsService,
  ) {}

  @Get()
  @Permissions(Permission.READ_MATERIALS, Permission.MANAGE_MATERIALS)
  async getMaterials(
    @Query() query: GetAdminMaterialsRequestDto,
    @CurrentUser() { permissions, }: IAccessTokenPayload,
  ): Promise<IGenericListPayloadResponse<IMaterialItemModel>> {
    return await this.materialsService.getPageAsAdmin(query, permissions);
  }

  @Get(':materialId')
  @Permissions(Permission.READ_MATERIALS, Permission.MANAGE_MATERIALS)
  async getMaterial(
    @Param('materialId', ParseUUIDPipe) materialId: string,
    @CurrentUser() { permissions, }: IAccessTokenPayload,
  ): Promise<IMaterialItemModel> {
    return await this.materialsService.getByIdAsAdmin(materialId, permissions);
  }

  @Post()
  @Permissions(Permission.MANAGE_MATERIALS)
  async createMaterial(@Body() { link, ...data }: CreateMaterialRequestDto): Promise<IMaterialItemModel> {
    return await this.materialsService.createMaterial(data, null, link);
  }

  @Put(':materialId')
  @Permissions(Permission.MANAGE_MATERIALS)
  async editMaterial(
    @Param('materialId', ParseUUIDPipe) materialId: string,
    @Body() data: EditMaterialRequestDto,
  ): Promise<IMaterialItemModel> {
    return await this.materialsService.editMaterial(materialId, data);
  }

  @Delete(':materialId')
  @Permissions(Permission.MANAGE_MATERIALS)
  async deleteMaterial(@Param('materialId', ParseUUIDPipe) materialId: string): Promise<IMaterialItemModel> {
    return await this.materialsService.deleteMaterial(materialId);
  }

  @Post(':materialId/links')
  @Permissions(Permission.MANAGE_MATERIALS)
  async linkMaterial(
    @Param('materialId', ParseUUIDPipe) materialId: string,
    @Body() link: MaterialLinkRequestDto,
  ): Promise<IMaterialItemModel> {
    return await this.materialsService.linkMaterial(materialId, link);
  }

  @Delete(':materialId/links/:type/:targetId')
  @Permissions(Permission.MANAGE_MATERIALS)
  async unlinkMaterial(@Param() { materialId, type, targetId, }: MaterialLinkParamsDto): Promise<IMaterialItemModel> {
    return await this.materialsService.unlinkMaterial(materialId, { type, targetId, });
  }
}
