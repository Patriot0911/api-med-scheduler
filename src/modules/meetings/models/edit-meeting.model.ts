export interface IEditMeetingModel {
  title: string;
  date: Date;
  duration: number;
  meetingUrl?: string | null;
  notes?: string | null;
  departmentIds?: string[] | null;
  teacherIds?: string[] | null;
  materialIds?: string[] | null;
};
