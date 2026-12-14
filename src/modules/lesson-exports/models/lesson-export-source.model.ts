import { ILessonActorModel } from 'src/modules/lesson/models/lesson-actor.model';

/** Where the exported lessons come from; fixed by the endpoint, never by client filters */
export type TLessonExportSource =
  | { type: 'department'; actor: ILessonActorModel }
  | { type: 'admin' };
