import type {
  AvailabilityStatus,
  LockScope,
  RoomType,
  ScoreBreakdown,
  SessionPlacement,
  SessionType,
  ValidationReport,
} from '../optimizer/domain.ts';

export type {
  AvailabilityStatus,
  LockScope,
  RoomType,
  ScoreBreakdown,
  SessionPlacement,
  SessionType,
  ValidationReport,
};

export type NavPageId =
  | 'dashboard'
  | 'timetable-management'
  | 'student-pdf-export'
  | 'editor'
  | 'copilot'
  | 'departments'
  | 'programs'
  | 'groups'
  | 'subjects'
  | 'faculty-directory'
  | 'faculty-availability'
  | 'faculty-workload'
  | 'rooms'
  | 'calendar'
  | 'assignments'
  | 'weekly-timetable'
  | 'monthly-timetable'
  | 'department-timetable'
  | 'faculty-timetable'
  | 'room-timetable'
  | 'versions'
  | 'excel-import'
  | 'conflicts'
  | 'reports'
  | 'settings';

export interface AcademicTerm {
  id: string;
  name: string;
  academicYear: string;
  startDate: string;
  endDate: string;
  workingDays: number[];
  isActive: boolean;
}

export interface Department {
  id: string;
  code: string;
  name: string;
  headName: string | null;
}

export interface AcademicProgram {
  id: string;
  departmentId: string;
  code: string;
  name: string;
  degreeLevel: string;
  durationSemesters: number;
}

export interface StudentGroup {
  id: string;
  departmentId: string;
  programId: string;
  termId: string;
  semester: number;
  section: string;
  name: string;
  studentCount: number;
}

export interface Subject {
  id: string;
  departmentId: string;
  code: string;
  name: string;
  sessionType: SessionType;
  weeklyHours: number;
  preferredRoomType: RoomType;
  requiredEquipment: string[];
}

export interface FacultyMember {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  departmentId: string;
  designation: string;
  maxWeeklyPeriods: number;
  isActive: boolean;
}

export interface FacultySubjectLink {
  id: string;
  facultyId: string;
  subjectId: string;
  proficiencyLevel: string;
}

export interface FacultyAvailabilityCell {
  id: string;
  facultyId: string;
  dayOfWeek: number;
  periodNumber: number;
  status: AvailabilityStatus;
}

export interface Room {
  id: string;
  code: string;
  name: string;
  building: string;
  roomType: RoomType;
  capacity: number;
  equipment: string[];
  departmentId: string | null;
  isAvailable: boolean;
}

export interface TimeSlot {
  id: string;
  periodNumber: number;
  label: string;
  startTime: string;
  endTime: string;
  isBreak: boolean;
  isAfternoon: boolean;
  sortOrder: number;
}

export interface CourseAssignment {
  id: string;
  termId: string;
  studentGroupId: string;
  subjectId: string;
  facultyId: string;
  periodsPerWeek: number;
  sessionPattern: number[];
  preferredRoomType: RoomType;
  requiredEquipment: string[];
}

export interface SchedulingRule {
  id: string;
  termId: string;
  name: string;
  ruleType: string;
  config: Record<string, unknown>;
  isEnabled: boolean;
}

export interface CalendarException {
  id: string;
  termId: string;
  date: string;
  title: string;
  exceptionType: 'HOLIDAY' | 'EXAM' | 'SPECIAL_WORKING_DAY' | 'EVENT';
  affectsAll: boolean;
  departmentId: string | null;
  notes: string | null;
}

export interface TimetableVersion {
  id: string;
  termId: string;
  versionNumber: number;
  label: string;
  status: 'DRAFT' | 'APPROVED' | 'PUBLISHED' | 'ARCHIVED';
  source: 'MANUAL' | 'SOLVER' | 'AI_COPILOT' | 'HYBRID' | 'RESTORED';
  parentVersionId: string | null;
  generationJobId: string | null;
  qualityScore: number;
  validationSummary: Record<string, unknown>;
  isLocked: boolean;
  createdBy: string;
  approvedBy: string | null;
  publishedAt: string | null;
  createdAt: string;
}

export interface DateSpecificOverride {
  id: string;
  versionId: string;
  date: string;
  originalSessionId: string | null;
  overrideType: 'CANCEL' | 'SUBSTITUTE_FACULTY' | 'CHANGE_ROOM' | 'EXTRA_SESSION';
  facultyId: string | null;
  roomId: string | null;
  subjectId: string | null;
  studentGroupId: string | null;
  startPeriod: number | null;
  duration: number | null;
  reason: string;
  createdBy: string;
}

export interface AiScheduleRequestRecord {
  id: string;
  termId: string;
  prompt: string;
  structuredParams: Record<string, unknown>;
  clarificationQuestion: string | null;
  solverStatus: string;
  proposedVersionId: string | null;
  generationJobId: string | null;
  validationResult: Record<string, unknown>;
  explanation: string;
  approvalStatus: string;
  createdBy: string;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface ImportJobRecord {
  id: string;
  entityType: string;
  fileName: string;
  status: string;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  createdBy: string;
  createdAt: string;
}

export interface BootstrapData {
  user: { uid: string; email: string; name: string };
  activeTerm: AcademicTerm;
  terms: AcademicTerm[];
  departments: Department[];
  programs: AcademicProgram[];
  studentGroups: StudentGroup[];
  subjects: Subject[];
  faculty: FacultyMember[];
  facultySubjects: FacultySubjectLink[];
  facultyAvailability: FacultyAvailabilityCell[];
  rooms: Room[];
  timeSlots: TimeSlot[];
  courseAssignments: CourseAssignment[];
  schedulingRules: SchedulingRule[];
  calendarExceptions: CalendarException[];
  timetableVersions: TimetableVersion[];
  selectedVersion: TimetableVersion | null;
  sessions: SessionPlacement[];
  dateSpecificOverrides: DateSpecificOverride[];
  validation: ValidationReport | null;
  score: ScoreBreakdown | null;
  aiRequests: AiScheduleRequestRecord[];
  auditLogs: AuditLogRecord[];
  importJobs: ImportJobRecord[];
}
