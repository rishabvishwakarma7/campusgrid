import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  role: text('role').notNull().default('admin'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const departments = pgTable('departments', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  headName: text('head_name'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const academicPrograms = pgTable(
  'academic_programs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    departmentId: uuid('department_id')
      .references(() => departments.id, { onDelete: 'cascade' })
      .notNull(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    degreeLevel: text('degree_level').notNull().default('Undergraduate'),
    durationSemesters: integer('duration_semesters').notNull().default(8),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_programs_dept').on(t.departmentId)]
);

export const academicTerms = pgTable('academic_terms', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  academicYear: text('academic_year').notNull(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  workingDays: jsonb('working_days').$type<number[]>().notNull().default([1, 2, 3, 4, 5, 6]),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const studentGroups = pgTable(
  'student_groups',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    departmentId: uuid('department_id')
      .references(() => departments.id, { onDelete: 'cascade' })
      .notNull(),
    programId: uuid('program_id')
      .references(() => academicPrograms.id, { onDelete: 'cascade' })
      .notNull(),
    termId: uuid('term_id')
      .references(() => academicTerms.id, { onDelete: 'cascade' })
      .notNull(),
    semester: integer('semester').notNull(),
    section: text('section').notNull(),
    name: text('name').notNull(),
    studentCount: integer('student_count').notNull().default(60),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_groups_dept').on(t.departmentId),
    index('idx_groups_term').on(t.termId),
  ]
);

export const subjects = pgTable(
  'subjects',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    departmentId: uuid('department_id')
      .references(() => departments.id, { onDelete: 'cascade' })
      .notNull(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    sessionType: text('session_type').notNull().default('THEORY'), // THEORY | PRACTICAL | SEMINAR
    weeklyHours: integer('weekly_hours').notNull().default(3),
    preferredRoomType: text('preferred_room_type').notNull().default('CLASSROOM'),
    requiredEquipment: jsonb('required_equipment').$type<string[]>().notNull().default([]),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_subjects_dept').on(t.departmentId)]
);

export const faculty = pgTable(
  'faculty',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    employeeCode: text('employee_code').notNull().unique(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    departmentId: uuid('department_id')
      .references(() => departments.id, { onDelete: 'cascade' })
      .notNull(),
    designation: text('designation').notNull().default('Assistant Professor'),
    maxWeeklyPeriods: integer('max_weekly_periods').notNull().default(18),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_faculty_dept').on(t.departmentId)]
);

export const facultySubjects = pgTable(
  'faculty_subjects',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    facultyId: uuid('faculty_id')
      .references(() => faculty.id, { onDelete: 'cascade' })
      .notNull(),
    subjectId: uuid('subject_id')
      .references(() => subjects.id, { onDelete: 'cascade' })
      .notNull(),
    proficiencyLevel: text('proficiency_level').notNull().default('PRIMARY'),
  },
  (t) => [
    index('idx_fac_sub_faculty').on(t.facultyId),
    index('idx_fac_sub_subject').on(t.subjectId),
  ]
);

export const facultyAvailability = pgTable(
  'faculty_availability',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    facultyId: uuid('faculty_id')
      .references(() => faculty.id, { onDelete: 'cascade' })
      .notNull(),
    dayOfWeek: integer('day_of_week').notNull(), // 1=Mon ... 6=Sat
    periodNumber: integer('period_number').notNull(),
    status: text('status').notNull().default('AVAILABLE'), // AVAILABLE | PREFERRED | UNAVAILABLE
  },
  (t) => [index('idx_fac_avail_faculty').on(t.facultyId)]
);

export const rooms = pgTable(
  'rooms',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    building: text('building').notNull().default('Main Academic Block'),
    roomType: text('room_type').notNull().default('CLASSROOM'), // CLASSROOM | COMPUTER_LAB | SPECIALIZED_LAB | SEMINAR_ROOM
    capacity: integer('capacity').notNull().default(60),
    equipment: jsonb('equipment').$type<string[]>().notNull().default([]),
    departmentId: uuid('department_id').references(() => departments.id, {
      onDelete: 'set null',
    }),
    isAvailable: boolean('is_available').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_rooms_type').on(t.roomType)]
);

export const timeSlots = pgTable('time_slots', {
  id: uuid('id').defaultRandom().primaryKey(),
  periodNumber: integer('period_number').notNull().unique(),
  label: text('label').notNull(),
  startTime: text('start_time').notNull(),
  endTime: text('end_time').notNull(),
  isBreak: boolean('is_break').notNull().default(false),
  isAfternoon: boolean('is_afternoon').notNull().default(false),
  sortOrder: integer('sort_order').notNull(),
});

export const courseAssignments = pgTable(
  'course_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    termId: uuid('term_id')
      .references(() => academicTerms.id, { onDelete: 'cascade' })
      .notNull(),
    studentGroupId: uuid('student_group_id')
      .references(() => studentGroups.id, { onDelete: 'cascade' })
      .notNull(),
    subjectId: uuid('subject_id')
      .references(() => subjects.id, { onDelete: 'cascade' })
      .notNull(),
    facultyId: uuid('faculty_id')
      .references(() => faculty.id, { onDelete: 'cascade' })
      .notNull(),
    periodsPerWeek: integer('periods_per_week').notNull(),
    sessionPattern: jsonb('session_pattern').$type<number[]>().notNull(),
    preferredRoomType: text('preferred_room_type').notNull().default('CLASSROOM'),
    requiredEquipment: jsonb('required_equipment').$type<string[]>().notNull().default([]),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_ca_term').on(t.termId),
    index('idx_ca_group').on(t.studentGroupId),
    index('idx_ca_faculty').on(t.facultyId),
  ]
);

export const schedulingRules = pgTable('scheduling_rules', {
  id: uuid('id').defaultRandom().primaryKey(),
  termId: uuid('term_id')
    .references(() => academicTerms.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  ruleType: text('rule_type').notNull(),
  config: jsonb('config').$type<Record<string, unknown>>().notNull().default({}),
  isEnabled: boolean('is_enabled').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const calendarExceptions = pgTable(
  'calendar_exceptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    termId: uuid('term_id')
      .references(() => academicTerms.id, { onDelete: 'cascade' })
      .notNull(),
    date: text('date').notNull(), // YYYY-MM-DD
    title: text('title').notNull(),
    exceptionType: text('exception_type').notNull(), // HOLIDAY | EXAM | SPECIAL_WORKING_DAY | EVENT
    affectsAll: boolean('affects_all').notNull().default(true),
    departmentId: uuid('department_id').references(() => departments.id, {
      onDelete: 'set null',
    }),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_cal_exc_date').on(t.date)]
);

export const generationJobs = pgTable('generation_jobs', {
  id: uuid('id').defaultRandom().primaryKey(),
  termId: uuid('term_id')
    .references(() => academicTerms.id, { onDelete: 'cascade' })
    .notNull(),
  status: text('status').notNull().default('PENDING'), // PENDING | RUNNING | COMPLETED | INFEASIBLE | FAILED
  scope: text('scope').notNull().default('ENTIRE_COLLEGE'),
  parameters: jsonb('parameters').$type<Record<string, unknown>>().notNull().default({}),
  qualityScore: integer('quality_score'),
  alternativeCount: integer('alternative_count').notNull().default(1),
  diagnostics: jsonb('diagnostics').$type<Record<string, unknown>>().notNull().default({}),
  durationMs: integer('duration_ms'),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  completedAt: timestamp('completed_at'),
});

export const timetableVersions = pgTable(
  'timetable_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    termId: uuid('term_id')
      .references(() => academicTerms.id, { onDelete: 'cascade' })
      .notNull(),
    versionNumber: integer('version_number').notNull(),
    label: text('label').notNull(),
    status: text('status').notNull().default('DRAFT'), // DRAFT | APPROVED | PUBLISHED | ARCHIVED
    source: text('source').notNull().default('MANUAL'), // MANUAL | SOLVER | AI_COPILOT | HYBRID | RESTORED
    parentVersionId: uuid('parent_version_id'),
    generationJobId: uuid('generation_job_id').references(() => generationJobs.id, {
      onDelete: 'set null',
    }),
    qualityScore: integer('quality_score').notNull().default(0),
    validationSummary: jsonb('validation_summary').$type<Record<string, unknown>>().notNull().default({}),
    isLocked: boolean('is_locked').notNull().default(false),
    createdBy: text('created_by').notNull(),
    approvedBy: text('approved_by'),
    publishedAt: timestamp('published_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_ttv_term_status').on(t.termId, t.status)]
);

export const timetableSessions = pgTable(
  'timetable_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    versionId: uuid('version_id')
      .references(() => timetableVersions.id, { onDelete: 'cascade' })
      .notNull(),
    studentGroupId: uuid('student_group_id')
      .references(() => studentGroups.id, { onDelete: 'cascade' })
      .notNull(),
    subjectId: uuid('subject_id')
      .references(() => subjects.id, { onDelete: 'cascade' })
      .notNull(),
    facultyId: uuid('faculty_id')
      .references(() => faculty.id, { onDelete: 'cascade' })
      .notNull(),
    roomId: uuid('room_id')
      .references(() => rooms.id, { onDelete: 'cascade' })
      .notNull(),
    courseAssignmentId: uuid('course_assignment_id'),
    dayOfWeek: integer('day_of_week').notNull(),
    startPeriod: integer('start_period').notNull(),
    duration: integer('duration').notNull().default(1),
    sessionType: text('session_type').notNull().default('THEORY'),
    isLocked: boolean('is_locked').notNull().default(false),
    lockScope: text('lock_scope'), // SESSION | DAY | GROUP | DEPARTMENT | FACULTY
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_tts_version').on(t.versionId),
    index('idx_tts_day_period').on(t.versionId, t.dayOfWeek, t.startPeriod),
    index('idx_tts_faculty').on(t.versionId, t.facultyId),
    index('idx_tts_room').on(t.versionId, t.roomId),
  ]
);

export const dateSpecificOverrides = pgTable(
  'date_specific_overrides',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    versionId: uuid('version_id')
      .references(() => timetableVersions.id, { onDelete: 'cascade' })
      .notNull(),
    date: text('date').notNull(),
    originalSessionId: uuid('original_session_id'),
    overrideType: text('override_type').notNull(), // CANCEL | SUBSTITUTE_FACULTY | CHANGE_ROOM | EXTRA_SESSION
    facultyId: uuid('faculty_id').references(() => faculty.id, { onDelete: 'set null' }),
    roomId: uuid('room_id').references(() => rooms.id, { onDelete: 'set null' }),
    subjectId: uuid('subject_id').references(() => subjects.id, { onDelete: 'set null' }),
    studentGroupId: uuid('student_group_id').references(() => studentGroups.id, {
      onDelete: 'set null',
    }),
    startPeriod: integer('start_period'),
    duration: integer('duration'),
    reason: text('reason').notNull(),
    createdBy: text('created_by').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_dso_version_date').on(t.versionId, t.date)]
);

export const importJobs = pgTable('import_jobs', {
  id: uuid('id').defaultRandom().primaryKey(),
  entityType: text('entity_type').notNull(),
  fileName: text('file_name').notNull(),
  status: text('status').notNull().default('VALIDATED'), // VALIDATED | COMMITTED | FAILED
  totalRows: integer('total_rows').notNull().default(0),
  validRows: integer('valid_rows').notNull().default(0),
  invalidRows: integer('invalid_rows').notNull().default(0),
  summary: jsonb('summary').$type<Record<string, unknown>>().notNull().default({}),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const scheduleChanges = pgTable(
  'schedule_changes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    versionId: uuid('version_id')
      .references(() => timetableVersions.id, { onDelete: 'cascade' })
      .notNull(),
    changeType: text('change_type').notNull(),
    description: text('description').notNull(),
    affectedCount: integer('affected_count').notNull().default(1),
    diffPayload: jsonb('diff_payload').$type<Record<string, unknown>>().notNull().default({}),
    createdBy: text('created_by').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_sc_version').on(t.versionId)]
);

export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  actorEmail: text('actor_email').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const aiScheduleRequests = pgTable('ai_schedule_requests', {
  id: uuid('id').defaultRandom().primaryKey(),
  termId: uuid('term_id')
    .references(() => academicTerms.id, { onDelete: 'cascade' })
    .notNull(),
  prompt: text('prompt').notNull(),
  structuredParams: jsonb('structured_params').$type<Record<string, unknown>>().notNull().default({}),
  clarificationQuestion: text('clarification_question'),
  solverStatus: text('solver_status').notNull().default('PENDING'),
  proposedVersionId: uuid('proposed_version_id').references(() => timetableVersions.id, {
    onDelete: 'set null',
  }),
  generationJobId: uuid('generation_job_id').references(() => generationJobs.id, {
    onDelete: 'set null',
  }),
  validationResult: jsonb('validation_result').$type<Record<string, unknown>>().notNull().default({}),
  explanation: text('explanation').notNull().default(''),
  approvalStatus: text('approval_status').notNull().default('PENDING'),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Relations
export const departmentsRelations = relations(departments, ({ many }) => ({
  programs: many(academicPrograms),
  faculty: many(faculty),
  subjects: many(subjects),
}));

export const timetableVersionsRelations = relations(timetableVersions, ({ many }) => ({
  sessions: many(timetableSessions),
  changes: many(scheduleChanges),
  overrides: many(dateSpecificOverrides),
}));

export const timetableSessionsRelations = relations(timetableSessions, ({ one }) => ({
  version: one(timetableVersions, {
    fields: [timetableSessions.versionId],
    references: [timetableVersions.id],
  }),
  studentGroup: one(studentGroups, {
    fields: [timetableSessions.studentGroupId],
    references: [studentGroups.id],
  }),
  subject: one(subjects, {
    fields: [timetableSessions.subjectId],
    references: [subjects.id],
  }),
  faculty: one(faculty, {
    fields: [timetableSessions.facultyId],
    references: [faculty.id],
  }),
  room: one(rooms, {
    fields: [timetableSessions.roomId],
    references: [rooms.id],
  }),
}));
