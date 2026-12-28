export interface HolidayDTO {
  id: string;
  workspaceId: string;
  holidayDate: string;
  name: string;
  createdAt: Date | string;
}

export interface DayOverrideRow {
  id: string;
  overrideDate: string;
  userId: string;
  userName: string;
  userEmail: string;
  allowedByName: string;
  reason: string | null;
}
