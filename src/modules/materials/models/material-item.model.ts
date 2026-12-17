export interface IMaterialDisciplineLinkModel {
  id: string;
  name: string;
  departmentName: string;
  canUnlink: boolean;
};

export interface IMaterialLessonLinkModel {
  id: string;
  date: Date | null;
  lessonTypeName: string;
  disciplineName: string | null;
  lessonGroupName: string | null;
  canUnlink: boolean;
};

export interface IMaterialMeetingLinkModel {
  id: string;
  title: string;
  date: Date;
  canUnlink: boolean;
};

export interface IMaterialLinksModel {
  disciplines: IMaterialDisciplineLinkModel[];
  lessons: IMaterialLessonLinkModel[];
  meetings: IMaterialMeetingLinkModel[];
};

export interface IMaterialItemModel {
  id: string;
  title: string;
  url: string;
  description: string | null;
  // null: created in the admin panel, or the author was deleted
  createdByTeacherId: string | null;
  createdByTeacherName: string | null;
  createdAt: Date;
  updatedAt: Date;
  canEdit: boolean;
  links: IMaterialLinksModel;
  // links whose target the actor does not see
  hiddenLinksCount: number;
};
