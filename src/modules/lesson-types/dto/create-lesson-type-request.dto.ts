import { ICreateLessonTypeModel } from '../models/create-lesson-type.model';
import { EditLessonTypeRequestDto } from './edit-lesson-type-request.dto';

export class CreateLessonTypeRequestDto extends EditLessonTypeRequestDto implements ICreateLessonTypeModel {}
