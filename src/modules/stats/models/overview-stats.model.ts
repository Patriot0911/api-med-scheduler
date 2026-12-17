import { ISemesterItemModel } from 'src/modules/semester/models/semester-item.model';

export interface IOverviewNextLessonModel {
  id: string;
  name: string;
  date: Date;
  duration: number;
};

export interface IOverviewNextMeetingModel {
  id: string;
  title: string;
  date: Date;
  duration: number;
  meetingUrl: string | null;
};

export interface IOverviewPersonalStatsModel {
  nextLesson: IOverviewNextLessonModel | null;
  weekLessons: number;
  todayLessons: number;
};

export interface ICompletedStatsModel {
  lessons: number;
};

export interface ICompletedTeachingStatsModel extends ICompletedStatsModel {
  minutes: number;
};

export interface IOverviewTeachingStatsModel extends IOverviewPersonalStatsModel {
  nextMeeting: IOverviewNextMeetingModel | null;
  departmentName: string | null;
  isHeadOfDepartment: boolean;
  completed: {
    month: ICompletedTeachingStatsModel;
    year: ICompletedTeachingStatsModel;
  };
};

export interface IOverviewStudyingStatsModel extends IOverviewPersonalStatsModel {
  groupName: string;
  studyYear: string;
  isGroupMonitor: boolean;
  completed: {
    month: ICompletedStatsModel;
    year: ICompletedStatsModel;
  };
};

export interface IOverviewStatsModel {
  currentSemester: ISemesterItemModel | null;
  semesterLessons: number | null;
  studentGroups: number;
  teachers: number;
  personal: {
    teaching: IOverviewTeachingStatsModel | null;
    studying: IOverviewStudyingStatsModel | null;
  };
};
