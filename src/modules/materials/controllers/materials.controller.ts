import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAccessGuard } from 'src/modules/auth/guards/access-refresh.guard';
import { LessonActor } from 'src/modules/lesson/decorators/lesson-actor.decorator';
import type { ILessonActorModel } from 'src/modules/lesson/models/lesson-actor.model';
import { IGenericListPayloadResponse } from 'src/shared/models/generic-list-payload.response';
import { ManagedMaterialsService } from '../services/managed-materials.service';
import { GetMaterialsRequestDto } from '../dto/get-materials-request.dto';
import { CreateMaterialRequestDto } from '../dto/create-material-request.dto';
import { EditMaterialRequestDto } from '../dto/edit-material-request.dto';
import { MaterialLinkParamsDto, MaterialLinkRequestDto } from '../dto/material-link-request.dto';
import { IMaterialItemModel } from '../models/material-item.model';

/** Teacher domain: the material library, see MaterialAccessService */
@ApiTags('Materials')
@Controller('api/materials')
@ApiBearerAuth()
@UseGuards(JwtAccessGuard)
export class MaterialsController {
  constructor(
    private readonly managedMaterialsService: ManagedMaterialsService,
  ) {}

  @Get()
  async getMaterials(
    @Query() query: GetMaterialsRequestDto,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IGenericListPayloadResponse<IMaterialItemModel>> {
    return await this.managedMaterialsService.getPage(query, actor);
  }

  @Get(':materialId')
  async getMaterial(
    @Param('materialId', ParseUUIDPipe) materialId: string,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IMaterialItemModel> {
    return await this.managedMaterialsService.getById(materialId, actor);
  }

  @Post()
  async createMaterial(
    @Body() data: CreateMaterialRequestDto,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IMaterialItemModel> {
    return await this.managedMaterialsService.createMaterial(data, actor);
  }

  @Put(':materialId')
  async editMaterial(
    @Param('materialId', ParseUUIDPipe) materialId: string,
    @Body() data: EditMaterialRequestDto,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IMaterialItemModel> {
    return await this.managedMaterialsService.editMaterial(materialId, data, actor);
  }

  @Delete(':materialId')
  async deleteMaterial(
    @Param('materialId', ParseUUIDPipe) materialId: string,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IMaterialItemModel> {
    return await this.managedMaterialsService.deleteMaterial(materialId, actor);
  }

  @Post(':materialId/links')
  async linkMaterial(
    @Param('materialId', ParseUUIDPipe) materialId: string,
    @Body() link: MaterialLinkRequestDto,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IMaterialItemModel> {
    return await this.managedMaterialsService.linkMaterial(materialId, link, actor);
  }

  @Delete(':materialId/links/:type/:targetId')
  async unlinkMaterial(
    @Param() { materialId, type, targetId, }: MaterialLinkParamsDto,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IMaterialItemModel> {
    return await this.managedMaterialsService.unlinkMaterial(materialId, { type, targetId, }, actor);
  }
}
