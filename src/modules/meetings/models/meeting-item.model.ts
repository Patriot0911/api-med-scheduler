export interface IMeetingRefModel {
  id: string;
  name: string;
};

// no url: full data — GET /meetings/:id/materials
export interface IMeetingMaterialRefModel {
  id: string;
  title: string;
};

export interface IMeetingItemModel {
  id: string;
  title: string;
  date: Date;
  duration: number;
  meetingUrl: string | null;
  notes: string | null;
  // null: created in the admin panel, or the author was deleted
  createdByTeacherId: string | null;
  createdByTeacherName: string | null;
  departments: IMeetingRefModel[];
  teachers: IMeetingRefModel[];
  materials: IMeetingMaterialRefModel[];
  canEdit: boolean;
};
