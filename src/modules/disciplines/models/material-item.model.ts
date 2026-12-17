export interface IMaterialItemModel {
  id: string;
  disciplineId: string;
  title: string;
  url: string;
  description: string | null;
  // null: added in the admin panel, or the author was deleted
  createdByTeacherId: string | null;
  createdByTeacherName: string | null;
  createdAt: Date;
  updatedAt: Date;
  canEdit: boolean;
};
