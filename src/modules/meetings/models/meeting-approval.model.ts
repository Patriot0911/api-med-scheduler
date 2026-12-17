// meetingId is null when the meeting is not visible to the actor
export interface IMeetingApprovalModel {
  meetingId: string | null;
  title: string;
  date: Date;
};
