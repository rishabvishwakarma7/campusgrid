export type RoomType = 'CLASSROOM' | 'COMPUTER_LAB' | 'SPECIALIZED_LAB' | 'SEMINAR_ROOM';
export type SessionType = 'THEORY' | 'PRACTICAL' | 'SEMINAR';
export type AvailabilityStatus = 'AVAILABLE' | 'PREFERRED' | 'UNAVAILABLE';
export type LockScope = 'SESSION' | 'DAY' | 'GROUP' | 'DEPARTMENT' | 'FACULTY';

export interface TimeSlotDef {
  periodNumber: number;
  label: string;
  startTime: string;
  endTime: string;
  isBreak: boolean;
  isAfternoon: boolean;
}

export interface StudentGroupDef {
  id: string;
  departmentId: string;
  departmentCode: string;
  programId: string;
  semester: number;
  section: string;
  name: string;
  studentCount: number;
}

export interface SubjectDef {
  id: string;
  departmentId: string;
  code: string;
  name: string;
  sessionType: SessionType;
  weeklyHours: number;
  preferredRoomType: RoomType;
  requiredEquipment: string[];
}

export interface FacultyDef {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  departmentId: string;
  maxWeeklyPeriods: number;
  isActive: boolean;
  qualifiedSubjectIds: string[];
  availability: Record<string, AvailabilityStatus>; // key: `${dayOfWeek}:${periodNumber}`
}

export interface RoomDef {
  id: string;
  code: string;
  name: string;
  roomType: RoomType;
  capacity: number;
  equipment: string[];
  departmentId: string | null;
  isAvailable: boolean;
}

export interface CourseRequirement {
  id: string;
  studentGroupId: string;
  subjectId: string;
  facultyId: string;
  periodsPerWeek: number;
  sessionPattern: number[];
  preferredRoomType: RoomType;
  requiredEquipment: string[];
}

export interface SessionPlacement {
  id?: string;
  courseAssignmentId?: string | null;
  studentGroupId: string;
  subjectId: string;
  facultyId: string;
  roomId: string;
  dayOfWeek: number;
  startPeriod: number;
  duration: number;
  sessionType: SessionType;
  isLocked: boolean;
  lockScope?: LockScope | null;
  notes?: string | null;
}

export interface SchedulingDomain {
  termId: string;
  workingDays: number[];
  timeSlots: TimeSlotDef[];
  studentGroups: StudentGroupDef[];
  subjects: SubjectDef[];
  faculty: FacultyDef[];
  rooms: RoomDef[];
  courseAssignments: CourseRequirement[];
}

export interface SolverConstraintsInput {
  scope?: 'ENTIRE_COLLEGE' | 'DEPARTMENT' | 'GROUP';
  targetDepartmentId?: string | null;
  targetGroupId?: string | null;
  unavailableFaculty?: Array<{ facultyId: string; days?: number[]; periods?: number[] }>;
  preferredDays?: number[];
  blockedSlots?: Array<{ dayOfWeek: number; periods: number[] }>;
  keepSaturdayAfternoonFree?: boolean;
  labBlockDuration?: number;
  preserveLockedSessions?: boolean;
  balanceFacultyWorkload?: boolean;
  avoidConsecutiveFacultyClasses?: boolean;
  minimizeStudentGaps?: boolean;
  minimizeFacultyGaps?: boolean;
  timeoutMs?: number;
  variantSeed?: number;
}

export type ConflictSeverity = 'HARD' | 'SOFT';

export type ConflictType =
  | 'FACULTY_DOUBLE_BOOKING'
  | 'GROUP_DOUBLE_BOOKING'
  | 'ROOM_DOUBLE_BOOKING'
  | 'FACULTY_UNAVAILABLE'
  | 'ROOM_CAPACITY_EXCEEDED'
  | 'ROOM_TYPE_MISMATCH'
  | 'EQUIPMENT_MISSING'
  | 'LAB_NON_CONSECUTIVE'
  | 'CROSSES_BREAK'
  | 'FACULTY_OVERLOAD'
  | 'MISSING_REQUIRED_PERIODS'
  | 'OVER_ALLOCATED_PERIODS'
  | 'LOCKED_SESSION_MODIFIED'
  | 'BLOCKED_SLOT_VIOLATION';

export interface ValidationConflict {
  id: string;
  severity: ConflictSeverity;
  type: ConflictType;
  message: string;
  dayOfWeek?: number;
  periodNumber?: number;
  sessionIds: string[];
  affectedEntities: {
    facultyId?: string;
    roomId?: string;
    studentGroupId?: string;
    subjectId?: string;
  };
  suggestion: string;
}

export interface ValidationReport {
  isValid: boolean;
  hardConflictCount: number;
  softWarningCount: number;
  conflicts: ValidationConflict[];
  checkedSessionCount: number;
}

export interface ScoreBreakdown {
  totalScore: number;
  workloadBalanceScore: number;
  studentCompactnessScore: number;
  facultyCompactnessScore: number;
  subjectDistributionScore: number;
  consecutiveReliefScore: number;
  roomUtilizationScore: number;
  preferenceMatchScore: number;
  facultyWorkloadStats: Array<{
    facultyId: string;
    name: string;
    assignedPeriods: number;
    maxPeriods: number;
    utilizationPct: number;
  }>;
}

export interface SolverDiagnostics {
  status: 'OPTIMAL' | 'FEASIBLE' | 'INFEASIBLE' | 'TIMEOUT';
  elapsedMs: number;
  totalTasks: number;
  placedTasks: number;
  lockedPreserved: number;
  infeasibilityReasons: string[];
}

export interface SolverResult {
  sessions: SessionPlacement[];
  validation: ValidationReport;
  score: ScoreBreakdown;
  diagnostics: SolverDiagnostics;
}
