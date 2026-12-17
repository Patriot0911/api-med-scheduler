export interface IMeetingRefModel {
  id: string;
  name: string;
};

// no url: the link opens only where the material rights apply
export interface IMeetingMaterialRefModel {
  id: string;
  title: string;
  disciplineId: string;
  disciplineName: string;
  departmentName: string;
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
