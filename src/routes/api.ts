import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import multer from 'multer';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  academicPrograms,
  academicTerms,
  aiScheduleRequests,
  auditLogs,
  calendarExceptions,
  courseAssignments,
  dateSpecificOverrides,
  departments,
  faculty,
  facultyAvailability,
  facultySubjects,
  generationJobs,
  importJobs,
  rooms,
  scheduleChanges,
  schedulingRules,
  studentGroups,
  subjects,
  timeSlots,
  timetableSessions,
  timetableVersions,
} from '../db/schema.ts';
import { ensureCollegeSeeded, resetAndReseedCollege } from '../db/seed.ts';
import { AuthRequest, requireAuth } from '../middleware/auth.ts';
import { loadSchedulingDomainFromDb, loadVersionSessions } from '../optimizer/dataLoader.ts';
import { LockScope, SessionPlacement, SessionType } from '../optimizer/domain.ts';
import { repairTimetable } from '../optimizer/repair.ts';
import { scoreTimetable } from '../optimizer/scorer.ts';
import { generateAlternatives, solveTimetable } from '../optimizer/solver.ts';
import { validateTimetable } from '../optimizer/validator.ts';
import {
  generateCopilotExplanation,
  interpretSchedulePrompt,
  toSolverConstraints,
} from '../services/aiCopilot.ts';
import {
  exportTimetableToExcelBuffer,
  generateTemplateWorkbook,
  parseExcelBuffer,
  TEMPLATE_DEFINITIONS,
  TemplateEntityKey,
} from '../services/excelService.ts';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

export const apiRouter = Router();

apiRouter.use(requireAuth);

async function logAudit(
  actorEmail: string,
  action: string,
  entityType: string,
  entityId: string,
  details: Record<string, unknown> = {}
) {
  await db.insert(auditLogs).values({
    actorEmail,
    action,
    entityType,
    entityId,
    details,
  });
}

async function createVersionSnapshot(params: {
  termId: string;
  label: string;
  status: 'DRAFT' | 'APPROVED' | 'PUBLISHED' | 'ARCHIVED';
  source: 'MANUAL' | 'SOLVER' | 'AI_COPILOT' | 'HYBRID' | 'RESTORED';
  parentVersionId?: string | null;
  generationJobId?: string | null;
  sessions: SessionPlacement[];
  createdBy: string;
  changeDescription: string;
}) {
  const existingVersions = await db
    .select()
    .from(timetableVersions)
    .where(eq(timetableVersions.termId, params.termId));
  const nextNumber =
    existingVersions.reduce((max, v) => Math.max(max, v.versionNumber), 0) + 1;

  const domain = await loadSchedulingDomainFromDb(params.termId);
  const validation = validateTimetable(domain, params.sessions);
  const score = scoreTimetable(domain, params.sessions);

  const [createdVersion] = await db
    .insert(timetableVersions)
    .values({
      termId: params.termId,
      versionNumber: nextNumber,
      label: params.label,
      status: params.status,
      source: params.source,
      parentVersionId: params.parentVersionId ?? null,
      generationJobId: params.generationJobId ?? null,
      qualityScore: score.totalScore,
      validationSummary: validation as unknown as Record<string, unknown>,
      isLocked: false,
      createdBy: params.createdBy,
    })
    .returning();

  if (params.sessions.length > 0) {
    await db.insert(timetableSessions).values(
      params.sessions.map((s) => ({
        versionId: createdVersion.id,
        studentGroupId: s.studentGroupId,
        subjectId: s.subjectId,
        facultyId: s.facultyId,
        roomId: s.roomId,
        courseAssignmentId: s.courseAssignmentId ?? null,
        dayOfWeek: s.dayOfWeek,
        startPeriod: s.startPeriod,
        duration: s.duration,
        sessionType: s.sessionType,
        isLocked: s.isLocked,
        lockScope: s.lockScope ?? null,
        notes: s.notes ?? null,
      }))
    );
  }

  await db.insert(scheduleChanges).values({
    versionId: createdVersion.id,
    changeType: params.source,
    description: params.changeDescription,
    affectedCount: params.sessions.length,
    diffPayload: {},
    createdBy: params.createdBy,
  });

  const savedSessions = await loadVersionSessions(createdVersion.id);
  return {
    version: createdVersion,
    sessions: savedSessions,
    validation,
    score,
  };
}

// ============================================================================
// BOOTSTRAP
// ============================================================================
apiRouter.get('/bootstrap', async (req: AuthRequest, res) => {
  try {
    await ensureCollegeSeeded();
    const [
      terms,
      depts,
      progs,
      groups,
      subjList,
      facList,
      facSubs,
      facAvails,
      roomList,
      slotList,
      assignments,
      rules,
      exceptions,
      versions,
      aiReqs,
      audits,
      imports,
    ] = await Promise.all([
      db.select().from(academicTerms),
      db.select().from(departments),
      db.select().from(academicPrograms),
      db.select().from(studentGroups),
      db.select().from(subjects),
      db.select().from(faculty),
      db.select().from(facultySubjects),
      db.select().from(facultyAvailability),
      db.select().from(rooms),
      db.select().from(timeSlots),
      db.select().from(courseAssignments),
      db.select().from(schedulingRules),
      db.select().from(calendarExceptions),
      db.select().from(timetableVersions).orderBy(desc(timetableVersions.versionNumber)),
      db.select().from(aiScheduleRequests).orderBy(desc(aiScheduleRequests.createdAt)),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(40),
      db.select().from(importJobs).orderBy(desc(importJobs.createdAt)).limit(20),
    ]);

    const activeTerm = terms.find((t) => t.isActive) ?? terms[0];
    const publishedVersion = versions.find((v) => v.status === 'PUBLISHED');
    const latestDraft = versions.find((v) => v.status === 'DRAFT');
    const selectedVersion = latestDraft ?? publishedVersion ?? versions[0] ?? null;

    let activeSessions: SessionPlacement[] = [];
    let overrides: Array<typeof dateSpecificOverrides.$inferSelect> = [];
    let validation = null;
    let score = null;

    if (selectedVersion && activeTerm) {
      activeSessions = await loadVersionSessions(selectedVersion.id);
      overrides = await db
        .select()
        .from(dateSpecificOverrides)
        .where(eq(dateSpecificOverrides.versionId, selectedVersion.id));
      const domain = await loadSchedulingDomainFromDb(activeTerm.id);
      validation = validateTimetable(domain, activeSessions);
      score = scoreTimetable(domain, activeSessions);
    }

    res.json({
      user: {
        uid: req.user?.uid,
        email: req.user?.email,
        name: req.user?.name || req.user?.email?.split('@')[0] || 'Administrator',
      },
      activeTerm,
      terms,
      departments: depts,
      programs: progs,
      studentGroups: groups,
      subjects: subjList,
      faculty: facList,
      facultySubjects: facSubs,
      facultyAvailability: facAvails,
      rooms: roomList,
      timeSlots: slotList.sort((a, b) => a.sortOrder - b.sortOrder),
      courseAssignments: assignments,
      schedulingRules: rules,
      calendarExceptions: exceptions,
      timetableVersions: versions,
      selectedVersion,
      sessions: activeSessions,
      dateSpecificOverrides: overrides,
      validation,
      score,
      aiRequests: aiReqs,
      auditLogs: audits,
      importJobs: imports,
    });
  } catch (err) {
    console.error('Bootstrap error:', err);
    res.status(500).json({ error: 'Failed to load CAMPUSGRID workspace.' });
  }
});

apiRouter.post('/admin/reset-seed', async (req: AuthRequest, res) => {
  try {
    await resetAndReseedCollege();
    await logAudit(
      req.user?.email || 'admin',
      'RESET_SEED_SIRT_REFERENCE',
      'academic_term',
      'sirt-bhopal'
    );
    res.json({ ok: true });
  } catch (err) {
    console.error('Reset seed failed:', err);
    res.status(500).json({ error: 'Failed to reset to SIRT Bhopal reference dataset.' });
  }
});

// ============================================================================
// ACADEMIC MANAGEMENT CRUD
// ============================================================================
apiRouter.post('/departments', async (req: AuthRequest, res) => {
  const schema = z.object({
    code: z.string().min(2).max(16),
    name: z.string().min(2).max(120),
    headName: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  try {
    const [created] = await db
      .insert(departments)
      .values({
        code: parsed.data.code.toUpperCase().trim(),
        name: parsed.data.name.trim(),
        headName: parsed.data.headName?.trim() || null,
      })
      .returning();
    await logAudit(req.user?.email || 'admin', 'CREATE_DEPARTMENT', 'department', created.id, created);
    res.status(201).json(created);
  } catch {
    res.status(400).json({ error: 'Department code already exists or invalid payload.' });
  }
});

apiRouter.delete('/departments/:id', async (req: AuthRequest, res) => {
  try {
    await db.delete(departments).where(eq(departments.id, req.params.id));
    await logAudit(req.user?.email || 'admin', 'DELETE_DEPARTMENT', 'department', req.params.id);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to delete department.' });
  }
});

apiRouter.post('/programs', async (req: AuthRequest, res) => {
  const schema = z.object({
    departmentId: z.string().uuid(),
    code: z.string().min(2).max(24),
    name: z.string().min(2).max(120),
    degreeLevel: z.string().default('Undergraduate'),
    durationSemesters: z.number().int().min(1).max(12).default(8),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  try {
    const [created] = await db
      .insert(academicPrograms)
      .values({
        ...parsed.data,
        code: parsed.data.code.toUpperCase().trim(),
      })
      .returning();
    await logAudit(req.user?.email || 'admin', 'CREATE_PROGRAM', 'program', created.id, created);
    res.status(201).json(created);
  } catch {
    res.status(400).json({ error: 'Program code already exists or invalid department.' });
  }
});

apiRouter.delete('/programs/:id', async (req: AuthRequest, res) => {
  try {
    await db.delete(academicPrograms).where(eq(academicPrograms.id, req.params.id));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to delete program.' });
  }
});

apiRouter.post('/student-groups', async (req: AuthRequest, res) => {
  const schema = z.object({
    departmentId: z.string().uuid(),
    programId: z.string().uuid(),
    termId: z.string().uuid(),
    semester: z.number().int().min(1).max(12),
    section: z.string().min(1).max(10),
    name: z.string().min(2).max(60),
    studentCount: z.number().int().min(1).max(300),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  try {
    const [created] = await db.insert(studentGroups).values(parsed.data).returning();
    await logAudit(req.user?.email || 'admin', 'CREATE_GROUP', 'student_group', created.id, created);
    res.status(201).json(created);
  } catch {
    res.status(400).json({ error: 'Failed to create student group.' });
  }
});

apiRouter.delete('/student-groups/:id', async (req: AuthRequest, res) => {
  try {
    await db.delete(studentGroups).where(eq(studentGroups.id, req.params.id));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to delete student group.' });
  }
});

apiRouter.post('/subjects', async (req: AuthRequest, res) => {
  const schema = z.object({
    departmentId: z.string().uuid(),
    code: z.string().min(2).max(20),
    name: z.string().min(2).max(140),
    sessionType: z.enum(['THEORY', 'PRACTICAL', 'SEMINAR']).default('THEORY'),
    weeklyHours: z.number().int().min(1).max(12),
    preferredRoomType: z
      .enum(['CLASSROOM', 'COMPUTER_LAB', 'SPECIALIZED_LAB', 'SEMINAR_ROOM'])
      .default('CLASSROOM'),
    requiredEquipment: z.array(z.string()).default([]),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  try {
    const [created] = await db
      .insert(subjects)
      .values({ ...parsed.data, code: parsed.data.code.toUpperCase().trim() })
      .returning();
    await logAudit(req.user?.email || 'admin', 'CREATE_SUBJECT', 'subject', created.id, created);
    res.status(201).json(created);
  } catch {
    res.status(400).json({ error: 'Subject code already exists or invalid payload.' });
  }
});

apiRouter.delete('/subjects/:id', async (req: AuthRequest, res) => {
  try {
    await db.delete(subjects).where(eq(subjects.id, req.params.id));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to delete subject.' });
  }
});

// ============================================================================
// FACULTY & AVAILABILITY MANAGEMENT
// ============================================================================
apiRouter.post('/faculty', async (req: AuthRequest, res) => {
  const schema = z.object({
    employeeCode: z.string().min(2).max(24),
    name: z.string().min(2).max(120),
    email: z.string().email(),
    departmentId: z.string().uuid(),
    designation: z.string().default('Assistant Professor'),
    maxWeeklyPeriods: z.number().int().min(2).max(40).default(18),
    qualifiedSubjectIds: z.array(z.string().uuid()).default([]),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  try {
    const [created] = await db
      .insert(faculty)
      .values({
        employeeCode: parsed.data.employeeCode.toUpperCase().trim(),
        name: parsed.data.name.trim(),
        email: parsed.data.email.trim(),
        departmentId: parsed.data.departmentId,
        designation: parsed.data.designation,
        maxWeeklyPeriods: parsed.data.maxWeeklyPeriods,
        isActive: true,
      })
      .returning();

    if (parsed.data.qualifiedSubjectIds.length > 0) {
      await db.insert(facultySubjects).values(
        parsed.data.qualifiedSubjectIds.map((subjectId) => ({
          facultyId: created.id,
          subjectId,
          proficiencyLevel: 'PRIMARY',
        }))
      );
    }

    const availRows: Array<{
      facultyId: string;
      dayOfWeek: number;
      periodNumber: number;
      status: string;
    }> = [];
    for (let d = 1; d <= 6; d++) {
      for (const p of [1, 2, 3, 4, 6, 7, 8]) {
        availRows.push({ facultyId: created.id, dayOfWeek: d, periodNumber: p, status: 'AVAILABLE' });
      }
    }
    await db.insert(facultyAvailability).values(availRows);

    await logAudit(req.user?.email || 'admin', 'CREATE_FACULTY', 'faculty', created.id, created);
    res.status(201).json(created);
  } catch {
    res.status(400).json({ error: 'Employee code already exists or invalid payload.' });
  }
});

apiRouter.delete('/faculty/:id', async (req: AuthRequest, res) => {
  try {
    await db.delete(faculty).where(eq(faculty.id, req.params.id));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to delete faculty member.' });
  }
});

apiRouter.put('/faculty/:id/availability', async (req: AuthRequest, res) => {
  const schema = z.object({
    cells: z.array(
      z.object({
        dayOfWeek: z.number().int().min(1).max(6),
        periodNumber: z.number().int().min(1).max(10),
        status: z.enum(['AVAILABLE', 'PREFERRED', 'UNAVAILABLE']),
      })
    ),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  try {
    const facId = req.params.id;
    await db.transaction(async (tx) => {
      await tx.delete(facultyAvailability).where(eq(facultyAvailability.facultyId, facId));
      if (parsed.data.cells.length > 0) {
        await tx.insert(facultyAvailability).values(
          parsed.data.cells.map((c) => ({
            facultyId: facId,
            dayOfWeek: c.dayOfWeek,
            periodNumber: c.periodNumber,
            status: c.status,
          }))
        );
      }
    });
    await logAudit(req.user?.email || 'admin', 'UPDATE_FACULTY_AVAILABILITY', 'faculty', facId);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to update faculty availability.' });
  }
});

// ============================================================================
// ROOMS, CALENDAR, COURSE ASSIGNMENTS, RULES
// ============================================================================
apiRouter.post('/rooms', async (req: AuthRequest, res) => {
  const schema = z.object({
    code: z.string().min(2).max(24),
    name: z.string().min(2).max(120),
    building: z.string().default('Main Academic Block'),
    roomType: z.enum(['CLASSROOM', 'COMPUTER_LAB', 'SPECIALIZED_LAB', 'SEMINAR_ROOM']),
    capacity: z.number().int().min(5).max(500),
    equipment: z.array(z.string()).default([]),
    departmentId: z.string().uuid().nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  try {
    const [created] = await db
      .insert(rooms)
      .values({
        ...parsed.data,
        code: parsed.data.code.toUpperCase().trim(),
        departmentId: parsed.data.departmentId ?? null,
        isAvailable: true,
      })
      .returning();
    await logAudit(req.user?.email || 'admin', 'CREATE_ROOM', 'room', created.id, created);
    res.status(201).json(created);
  } catch {
    res.status(400).json({ error: 'Room code already exists or invalid payload.' });
  }
});

apiRouter.delete('/rooms/:id', async (req: AuthRequest, res) => {
  try {
    await db.delete(rooms).where(eq(rooms.id, req.params.id));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to delete room.' });
  }
});

apiRouter.post('/course-assignments', async (req: AuthRequest, res) => {
  const schema = z.object({
    termId: z.string().uuid(),
    studentGroupId: z.string().uuid(),
    subjectId: z.string().uuid(),
    facultyId: z.string().uuid(),
    periodsPerWeek: z.number().int().min(1).max(12),
    sessionPattern: z.array(z.number().int().min(1).max(4)).min(1),
    preferredRoomType: z.enum(['CLASSROOM', 'COMPUTER_LAB', 'SPECIALIZED_LAB', 'SEMINAR_ROOM']),
    requiredEquipment: z.array(z.string()).default([]),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  const sum = parsed.data.sessionPattern.reduce((a, b) => a + b, 0);
  if (sum !== parsed.data.periodsPerWeek) {
    return res.status(400).json({
      error: `Session pattern sum (${sum}) must equal required weekly periods (${parsed.data.periodsPerWeek}).`,
    });
  }
  try {
    const [created] = await db.insert(courseAssignments).values(parsed.data).returning();
    await logAudit(
      req.user?.email || 'admin',
      'CREATE_COURSE_ASSIGNMENT',
      'course_assignment',
      created.id,
      created
    );
    res.status(201).json(created);
  } catch {
    res.status(400).json({ error: 'Failed to create course assignment.' });
  }
});

apiRouter.delete('/course-assignments/:id', async (req: AuthRequest, res) => {
  try {
    await db.delete(courseAssignments).where(eq(courseAssignments.id, req.params.id));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to delete course assignment.' });
  }
});

apiRouter.post('/calendar-exceptions', async (req: AuthRequest, res) => {
  const schema = z.object({
    termId: z.string().uuid(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    title: z.string().min(2).max(120),
    exceptionType: z.enum(['HOLIDAY', 'EXAM', 'SPECIAL_WORKING_DAY', 'EVENT']),
    affectsAll: z.boolean().default(true),
    departmentId: z.string().uuid().nullable().optional(),
    notes: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  try {
    const [created] = await db
      .insert(calendarExceptions)
      .values({
        ...parsed.data,
        departmentId: parsed.data.departmentId ?? null,
        notes: parsed.data.notes ?? null,
      })
      .returning();
    res.status(201).json(created);
  } catch {
    res.status(500).json({ error: 'Failed to add calendar exception.' });
  }
});

apiRouter.delete('/calendar-exceptions/:id', async (req: AuthRequest, res) => {
  try {
    await db.delete(calendarExceptions).where(eq(calendarExceptions.id, req.params.id));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to remove calendar exception.' });
  }
});

apiRouter.put('/scheduling-rules/:id', async (req: AuthRequest, res) => {
  const schema = z.object({ isEnabled: z.boolean() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid rule update.' });
  try {
    const [updated] = await db
      .update(schedulingRules)
      .set({ isEnabled: parsed.data.isEnabled })
      .where(eq(schedulingRules.id, req.params.id))
      .returning();
    res.json(updated);
  } catch {
    res.status(500).json({ error: 'Failed to update scheduling rule.' });
  }
});

// ============================================================================
// TIMETABLE VERSIONS, EDITOR, VALIDATION, LOCKING, DIFF, APPROVE, PUBLISH
// ============================================================================
const SessionPayloadSchema = z.object({
  id: z.string().optional(),
  courseAssignmentId: z.string().nullable().optional(),
  studentGroupId: z.string().uuid(),
  subjectId: z.string().uuid(),
  facultyId: z.string().uuid(),
  roomId: z.string().uuid(),
  dayOfWeek: z.number().int().min(1).max(6),
  startPeriod: z.number().int().min(1).max(12),
  duration: z.number().int().min(1).max(4),
  sessionType: z.enum(['THEORY', 'PRACTICAL', 'SEMINAR']),
  isLocked: z.boolean().default(false),
  lockScope: z.enum(['SESSION', 'DAY', 'GROUP', 'DEPARTMENT', 'FACULTY']).nullable().optional(),
  notes: z.string().nullable().optional(),
});

apiRouter.get('/timetables/:id', async (req: AuthRequest, res) => {
  try {
    const [version] = await db
      .select()
      .from(timetableVersions)
      .where(eq(timetableVersions.id, req.params.id));
    if (!version) return res.status(404).json({ error: 'Timetable version not found.' });

    const sessions = await loadVersionSessions(version.id);
    const overrides = await db
      .select()
      .from(dateSpecificOverrides)
      .where(eq(dateSpecificOverrides.versionId, version.id));
    const domain = await loadSchedulingDomainFromDb(version.termId);
    const validation = validateTimetable(domain, sessions);
    const score = scoreTimetable(domain, sessions);

    res.json({ version, sessions, overrides, validation, score });
  } catch {
    res.status(500).json({ error: 'Failed to load timetable version.' });
  }
});

apiRouter.post('/timetables/:id/validate', async (req: AuthRequest, res) => {
  const schema = z.object({
    sessions: z.array(SessionPayloadSchema),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  try {
    const [version] = await db
      .select()
      .from(timetableVersions)
      .where(eq(timetableVersions.id, req.params.id));
    if (!version) return res.status(404).json({ error: 'Timetable version not found.' });

    const current = await loadVersionSessions(version.id);
    const domain = await loadSchedulingDomainFromDb(version.termId);
    const validation = validateTimetable(domain, parsed.data.sessions, {
      lockedBaseline: current.filter((s) => s.isLocked),
    });
    const score = scoreTimetable(domain, parsed.data.sessions);

    res.json({ validation, score });
  } catch {
    res.status(500).json({ error: 'Validation check failed.' });
  }
});

apiRouter.post('/timetables/:id/commit-draft', async (req: AuthRequest, res) => {
  const schema = z.object({
    sessions: z.array(SessionPayloadSchema),
    changeDescription: z.string().min(2).max(240).default('Manual timetable adjustment'),
    label: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  try {
    const [sourceVersion] = await db
      .select()
      .from(timetableVersions)
      .where(eq(timetableVersions.id, req.params.id));
    if (!sourceVersion) return res.status(404).json({ error: 'Source timetable version not found.' });

    const domain = await loadSchedulingDomainFromDb(sourceVersion.termId);
    const currentLocked = (await loadVersionSessions(sourceVersion.id)).filter((s) => s.isLocked);
    const validation = validateTimetable(domain, parsed.data.sessions, {
      lockedBaseline: currentLocked,
    });

    if (!validation.isValid) {
      return res.status(422).json({
        error: 'Proposed draft violates one or more hard scheduling constraints.',
        validation,
      });
    }

    const actor = req.user?.email || 'admin@campusgrid.edu';

    // Never mutate PUBLISHED versions in-place — create a new DRAFT version
    if (sourceVersion.status === 'PUBLISHED' || sourceVersion.status === 'APPROVED') {
      const created = await createVersionSnapshot({
        termId: sourceVersion.termId,
        label: parsed.data.label || `Draft from v${sourceVersion.versionNumber}`,
        status: 'DRAFT',
        source: 'MANUAL',
        parentVersionId: sourceVersion.id,
        sessions: parsed.data.sessions,
        createdBy: actor,
        changeDescription: parsed.data.changeDescription,
      });
      await logAudit(actor, 'CREATE_DRAFT_FROM_PUBLISHED', 'timetable_version', created.version.id);
      return res.status(201).json(created);
    }

    // Update existing DRAFT version transactionally
    const score = scoreTimetable(domain, parsed.data.sessions);
    await db.transaction(async (tx) => {
      await tx.delete(timetableSessions).where(eq(timetableSessions.versionId, sourceVersion.id));
      if (parsed.data.sessions.length > 0) {
        await tx.insert(timetableSessions).values(
          parsed.data.sessions.map((s) => ({
            versionId: sourceVersion.id,
            studentGroupId: s.studentGroupId,
            subjectId: s.subjectId,
            facultyId: s.facultyId,
            roomId: s.roomId,
            courseAssignmentId: s.courseAssignmentId ?? null,
            dayOfWeek: s.dayOfWeek,
            startPeriod: s.startPeriod,
            duration: s.duration,
            sessionType: s.sessionType,
            isLocked: s.isLocked,
            lockScope: s.lockScope ?? null,
            notes: s.notes ?? null,
          }))
        );
      }
      await tx
        .update(timetableVersions)
        .set({
          qualityScore: score.totalScore,
          validationSummary: validation as unknown as Record<string, unknown>,
        })
        .where(eq(timetableVersions.id, sourceVersion.id));
      await tx.insert(scheduleChanges).values({
        versionId: sourceVersion.id,
        changeType: 'MANUAL_EDIT',
        description: parsed.data.changeDescription,
        affectedCount: parsed.data.sessions.length,
        diffPayload: {},
        createdBy: actor,
      });
    });

    const [updatedVersion] = await db
      .select()
      .from(timetableVersions)
      .where(eq(timetableVersions.id, sourceVersion.id));
    const savedSessions = await loadVersionSessions(sourceVersion.id);

    await logAudit(actor, 'UPDATE_DRAFT_TIMETABLE', 'timetable_version', sourceVersion.id, {
      description: parsed.data.changeDescription,
    });

    res.json({
      version: updatedVersion,
      sessions: savedSessions,
      validation,
      score,
    });
  } catch (err) {
    console.error('Commit draft error:', err);
    res.status(500).json({ error: 'Failed to save timetable draft.' });
  }
});

apiRouter.post('/timetables/:id/toggle-lock', async (req: AuthRequest, res) => {
  const schema = z.object({
    lock: z.boolean(),
    scope: z.enum(['SESSION', 'DAY', 'GROUP', 'DEPARTMENT', 'FACULTY']),
    sessionId: z.string().uuid().optional(),
    dayOfWeek: z.number().int().min(1).max(6).optional(),
    studentGroupId: z.string().uuid().optional(),
    departmentId: z.string().uuid().optional(),
    facultyId: z.string().uuid().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  try {
    const [version] = await db
      .select()
      .from(timetableVersions)
      .where(eq(timetableVersions.id, req.params.id));
    if (!version) return res.status(404).json({ error: 'Version not found.' });

    const sessions = await loadVersionSessions(version.id);
    const groups = await db.select().from(studentGroups);
    const groupDeptMap = new Map(groups.map((g) => [g.id, g.departmentId]));

    const updatedSessions = sessions.map((s) => {
      let match = false;
      if (parsed.data.scope === 'SESSION' && s.id === parsed.data.sessionId) match = true;
      if (parsed.data.scope === 'DAY' && s.dayOfWeek === parsed.data.dayOfWeek) match = true;
      if (parsed.data.scope === 'GROUP' && s.studentGroupId === parsed.data.studentGroupId) match = true;
      if (
        parsed.data.scope === 'DEPARTMENT' &&
        groupDeptMap.get(s.studentGroupId) === parsed.data.departmentId
      ) {
        match = true;
      }
      if (parsed.data.scope === 'FACULTY' && s.facultyId === parsed.data.facultyId) match = true;

      if (!match) return s;
      return {
        ...s,
        isLocked: parsed.data.lock,
        lockScope: parsed.data.lock ? (parsed.data.scope as LockScope) : null,
      };
    });

    // Update lock flags in place
    await db.transaction(async (tx) => {
      for (const s of updatedSessions) {
        if (s.id) {
          await tx
            .update(timetableSessions)
            .set({ isLocked: s.isLocked, lockScope: s.lockScope ?? null })
            .where(eq(timetableSessions.id, s.id));
        }
      }
    });

    await logAudit(req.user?.email || 'admin', 'TOGGLE_LOCK', 'timetable_version', version.id, parsed.data);
    res.json({ sessions: updatedSessions });
  } catch {
    res.status(500).json({ error: 'Failed to update lock status.' });
  }
});

apiRouter.get('/timetables/:id/compare/:otherId', async (req: AuthRequest, res) => {
  try {
    const [vA, vB] = await Promise.all([
      loadVersionSessions(req.params.id),
      loadVersionSessions(req.params.otherId),
    ]);
    const sig = (s: SessionPlacement) =>
      `${s.studentGroupId}|${s.subjectId}|${s.facultyId}|${s.roomId}|${s.dayOfWeek}|${s.startPeriod}|${s.duration}`;

    const setA = new Set(vA.map(sig));
    const setB = new Set(vB.map(sig));

    const added = vB.filter((s) => !setA.has(sig(s)));
    const removed = vA.filter((s) => !setB.has(sig(s)));
    const unchangedCount = vB.length - added.length;

    res.json({ added, removed, unchangedCount });
  } catch {
    res.status(500).json({ error: 'Failed to compare timetable versions.' });
  }
});

apiRouter.post('/timetables/:id/approve', async (req: AuthRequest, res) => {
  try {
    const [version] = await db
      .select()
      .from(timetableVersions)
      .where(eq(timetableVersions.id, req.params.id));
    if (!version) return res.status(404).json({ error: 'Timetable version not found.' });

    const sessions = await loadVersionSessions(version.id);
    const domain = await loadSchedulingDomainFromDb(version.termId);
    const validation = validateTimetable(domain, sessions);

    if (!validation.isValid) {
      return res.status(422).json({
        error: `Cannot approve timetable: ${validation.hardConflictCount} hard constraint conflict(s) remain.`,
        validation,
      });
    }

    const actor = req.user?.email || 'admin@campusgrid.edu';
    const [updated] = await db
      .update(timetableVersions)
      .set({
        status: 'APPROVED',
        approvedBy: actor,
        validationSummary: validation as unknown as Record<string, unknown>,
      })
      .where(eq(timetableVersions.id, version.id))
      .returning();

    await logAudit(actor, 'APPROVE_TIMETABLE', 'timetable_version', version.id);
    res.json({ version: updated, validation });
  } catch {
    res.status(500).json({ error: 'Failed to approve timetable version.' });
  }
});

apiRouter.post('/timetables/:id/publish', async (req: AuthRequest, res) => {
  try {
    const [version] = await db
      .select()
      .from(timetableVersions)
      .where(eq(timetableVersions.id, req.params.id));
    if (!version) return res.status(404).json({ error: 'Timetable version not found.' });

    const sessions = await loadVersionSessions(version.id);
    const domain = await loadSchedulingDomainFromDb(version.termId);
    const validation = validateTimetable(domain, sessions);

    if (!validation.isValid) {
      return res.status(422).json({
        error: `Cannot publish timetable: ${validation.hardConflictCount} hard constraint conflict(s) detected.`,
        validation,
      });
    }

    const actor = req.user?.email || 'admin@campusgrid.edu';
    await db.transaction(async (tx) => {
      await tx
        .update(timetableVersions)
        .set({ status: 'ARCHIVED' })
        .where(
          and(
            eq(timetableVersions.termId, version.termId),
            eq(timetableVersions.status, 'PUBLISHED')
          )
        );
      await tx
        .update(timetableVersions)
        .set({
          status: 'PUBLISHED',
          approvedBy: version.approvedBy || actor,
          publishedAt: new Date(),
          isLocked: true,
        })
        .where(eq(timetableVersions.id, version.id));
    });

    const [published] = await db
      .select()
      .from(timetableVersions)
      .where(eq(timetableVersions.id, version.id));

    await logAudit(actor, 'PUBLISH_TIMETABLE', 'timetable_version', version.id);
    res.json({ version: published, validation });
  } catch {
    res.status(500).json({ error: 'Failed to publish timetable version.' });
  }
});

apiRouter.post('/timetables/:id/restore', async (req: AuthRequest, res) => {
  try {
    const [version] = await db
      .select()
      .from(timetableVersions)
      .where(eq(timetableVersions.id, req.params.id));
    if (!version) return res.status(404).json({ error: 'Timetable version not found.' });

    const sessions = await loadVersionSessions(version.id);
    const actor = req.user?.email || 'admin@campusgrid.edu';
    const restored = await createVersionSnapshot({
      termId: version.termId,
      label: `Restored Draft from v${version.versionNumber}`,
      status: 'DRAFT',
      source: 'RESTORED',
      parentVersionId: version.id,
      sessions,
      createdBy: actor,
      changeDescription: `Restored version v${version.versionNumber} (${version.label}) as new draft`,
    });

    await logAudit(actor, 'RESTORE_VERSION', 'timetable_version', restored.version.id, {
      restoredFrom: version.id,
    });
    res.status(201).json(restored);
  } catch {
    res.status(500).json({ error: 'Failed to restore timetable version.' });
  }
});

apiRouter.post('/timetables/:id/overrides', async (req: AuthRequest, res) => {
  const schema = z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    originalSessionId: z.string().uuid().nullable().optional(),
    overrideType: z.enum(['CANCEL', 'SUBSTITUTE_FACULTY', 'CHANGE_ROOM', 'EXTRA_SESSION']),
    facultyId: z.string().uuid().nullable().optional(),
    roomId: z.string().uuid().nullable().optional(),
    subjectId: z.string().uuid().nullable().optional(),
    studentGroupId: z.string().uuid().nullable().optional(),
    startPeriod: z.number().int().min(1).max(10).nullable().optional(),
    duration: z.number().int().min(1).max(4).nullable().optional(),
    reason: z.string().min(2).max(200),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  try {
    const [created] = await db
      .insert(dateSpecificOverrides)
      .values({
        versionId: req.params.id,
        ...parsed.data,
        createdBy: req.user?.email || 'admin@campusgrid.edu',
      })
      .returning();
    res.status(201).json(created);
  } catch {
    res.status(500).json({ error: 'Failed to save date override.' });
  }
});

apiRouter.delete('/overrides/:overrideId', async (req: AuthRequest, res) => {
  try {
    await db.delete(dateSpecificOverrides).where(eq(dateSpecificOverrides.id, req.params.overrideId));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to remove date override.' });
  }
});

// ============================================================================
// OPTIMIZER GENERATION & REPAIR
// ============================================================================
apiRouter.post('/scheduling/generate', async (req: AuthRequest, res) => {
  const schema = z.object({
    termId: z.string().uuid().optional(),
    baseVersionId: z.string().uuid().optional(),
    scope: z.enum(['ENTIRE_COLLEGE', 'DEPARTMENT', 'GROUP']).default('ENTIRE_COLLEGE'),
    targetDepartmentId: z.string().uuid().nullable().optional(),
    targetGroupId: z.string().uuid().nullable().optional(),
    keepSaturdayAfternoonFree: z.boolean().default(false),
    preserveLockedSessions: z.boolean().default(true),
    balanceFacultyWorkload: z.boolean().default(true),
    alternativesCount: z.number().int().min(1).max(3).default(2),
    label: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });

  try {
    const domain = await loadSchedulingDomainFromDb(parsed.data.termId);
    const baseSessions = parsed.data.baseVersionId
      ? await loadVersionSessions(parsed.data.baseVersionId)
      : [];

    const constraints = {
      scope: parsed.data.scope,
      targetDepartmentId: parsed.data.targetDepartmentId ?? null,
      targetGroupId: parsed.data.targetGroupId ?? null,
      keepSaturdayAfternoonFree: parsed.data.keepSaturdayAfternoonFree,
      preserveLockedSessions: parsed.data.preserveLockedSessions,
      balanceFacultyWorkload: parsed.data.balanceFacultyWorkload,
      minimizeStudentGaps: true,
      minimizeFacultyGaps: true,
    };

    const alternatives = generateAlternatives(
      domain,
      baseSessions,
      constraints,
      parsed.data.alternativesCount
    );
    const best = alternatives[0];
    const actor = req.user?.email || 'admin@campusgrid.edu';

    const [job] = await db
      .insert(generationJobs)
      .values({
        termId: domain.termId,
        status: best.validation.isValid ? 'COMPLETED' : 'INFEASIBLE',
        scope: parsed.data.scope,
        parameters: constraints,
        qualityScore: best.score.totalScore,
        alternativeCount: alternatives.length,
        diagnostics: best.diagnostics as unknown as Record<string, unknown>,
        durationMs: best.diagnostics.elapsedMs,
        createdBy: actor,
        completedAt: new Date(),
      })
      .returning();

    const created = await createVersionSnapshot({
      termId: domain.termId,
      label:
        parsed.data.label ||
        `Solver Draft (${parsed.data.scope === 'ENTIRE_COLLEGE' ? 'College-Wide' : parsed.data.scope})`,
      status: 'DRAFT',
      source: baseSessions.some((s) => s.isLocked) ? 'HYBRID' : 'SOLVER',
      parentVersionId: parsed.data.baseVersionId ?? null,
      generationJobId: job.id,
      sessions: best.sessions,
      createdBy: actor,
      changeDescription: `Generated timetable via constraint solver (Score ${best.score.totalScore}/100, ${best.validation.hardConflictCount} conflicts)`,
    });

    await logAudit(actor, 'RUN_OPTIMIZER', 'generation_job', job.id, {
      versionId: created.version.id,
      qualityScore: best.score.totalScore,
      isValid: best.validation.isValid,
    });

    res.status(201).json({
      job,
      ...created,
      alternatives: alternatives.map((alt, idx) => ({
        index: idx + 1,
        qualityScore: alt.score.totalScore,
        isValid: alt.validation.isValid,
        hardConflictCount: alt.validation.hardConflictCount,
        workloadBalanceScore: alt.score.workloadBalanceScore,
        studentCompactnessScore: alt.score.studentCompactnessScore,
        sessions: alt.sessions,
        validation: alt.validation,
        score: alt.score,
      })),
    });
  } catch (err) {
    console.error('Solver generation failed:', err);
    res.status(500).json({ error: 'Optimization engine execution failed.' });
  }
});

apiRouter.post('/timetables/:id/repair', async (req: AuthRequest, res) => {
  const schema = z.object({
    unavailableFacultyId: z.string().uuid().optional(),
    unavailableDays: z.array(z.number().int().min(1).max(6)).optional(),
    preferAlternativeFaculty: z.boolean().default(true),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  try {
    const [version] = await db
      .select()
      .from(timetableVersions)
      .where(eq(timetableVersions.id, req.params.id));
    if (!version) return res.status(404).json({ error: 'Version not found.' });

    const domain = await loadSchedulingDomainFromDb(version.termId);
    const current = await loadVersionSessions(version.id);
    const outcome = repairTimetable(domain, current, parsed.data);
    const actor = req.user?.email || 'admin@campusgrid.edu';

    const created = await createVersionSnapshot({
      termId: version.termId,
      label: `Repaired Draft from v${version.versionNumber}`,
      status: 'DRAFT',
      source: 'HYBRID',
      parentVersionId: version.id,
      sessions: outcome.result.sessions,
      createdBy: actor,
      changeDescription: outcome.summary.join(' '),
    });

    await logAudit(actor, 'REPAIR_TIMETABLE', 'timetable_version', created.version.id, {
      changedSessionCount: outcome.changedSessionCount,
      summary: outcome.summary,
    });

    res.status(201).json({
      ...created,
      changedSessionCount: outcome.changedSessionCount,
      summary: outcome.summary,
    });
  } catch {
    res.status(500).json({ error: 'Timetable repair failed.' });
  }
});

// ============================================================================
// AI SCHEDULE COPILOT
// ============================================================================
apiRouter.post('/ai/schedule-request', async (req: AuthRequest, res) => {
  const schema = z.object({
    prompt: z.string().min(3).max(1500),
    baseVersionId: z.string().uuid().optional(),
    history: z
      .array(z.object({ role: z.enum(['user', 'assistant']), text: z.string() }))
      .default([]),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });

  try {
    const domain = await loadSchedulingDomainFromDb();
    const [depts, allVersions] = await Promise.all([
      db.select().from(departments),
      db
        .select()
        .from(timetableVersions)
        .where(eq(timetableVersions.termId, domain.termId))
        .orderBy(desc(timetableVersions.versionNumber)),
    ]);

    const baseVersion = parsed.data.baseVersionId
      ? allVersions.find((v) => v.id === parsed.data.baseVersionId)
      : allVersions.find((v) => v.status === 'DRAFT') ?? allVersions[0];

    const baseSessions = baseVersion ? await loadVersionSessions(baseVersion.id) : [];
    const currentValidation = validateTimetable(domain, baseSessions);
    const actor = req.user?.email || 'admin@campusgrid.edu';

    const structured = await interpretSchedulePrompt(
      parsed.data.prompt,
      {
        departments: depts.map((d) => ({ id: d.id, code: d.code, name: d.name })),
        studentGroups: domain.studentGroups.map((g) => ({
          id: g.id,
          name: g.name,
          departmentId: g.departmentId,
          semester: g.semester,
          section: g.section,
        })),
        faculty: domain.faculty.map((f) => ({
          id: f.id,
          employeeCode: f.employeeCode,
          name: f.name,
          departmentId: f.departmentId,
          maxWeeklyPeriods: f.maxWeeklyPeriods,
        })),
        subjects: domain.subjects.map((s) => ({
          id: s.id,
          code: s.code,
          name: s.name,
          sessionType: s.sessionType,
        })),
        rooms: domain.rooms.map((r) => ({
          id: r.id,
          code: r.code,
          name: r.name,
          roomType: r.roomType,
          capacity: r.capacity,
        })),
        currentConflicts: currentValidation.conflicts.slice(0, 10).map((c) => ({
          type: c.type,
          message: c.message,
          severity: c.severity,
        })),
      },
      parsed.data.history
    );

    // Branch 1: Clarification Needed
    if (structured.action === 'CLARIFICATION_NEEDED') {
      const [aiRow] = await db
        .insert(aiScheduleRequests)
        .values({
          termId: domain.termId,
          prompt: parsed.data.prompt,
          structuredParams: structured as unknown as Record<string, unknown>,
          clarificationQuestion:
            structured.clarificationQuestion ||
            'Could you specify which department, semester, or faculty member should be targeted?',
          solverStatus: 'SKIPPED',
          validationResult: {},
          explanation: structured.clarificationQuestion || structured.reasoningSummary,
          approvalStatus: 'CLARIFICATION_NEEDED',
          createdBy: actor,
        })
        .returning();
      return res.json({ request: aiRow, structured, proposed: null });
    }

    // Branch 2: Conflict Explanation
    if (structured.action === 'EXPLAIN_CONFLICT') {
      const explanation = await generateCopilotExplanation(
        parsed.data.prompt,
        structured,
        currentValidation,
        baseVersion?.qualityScore ?? 0,
        domain
      );
      const [aiRow] = await db
        .insert(aiScheduleRequests)
        .values({
          termId: domain.termId,
          prompt: parsed.data.prompt,
          structuredParams: structured as unknown as Record<string, unknown>,
          solverStatus: 'ANALYZED',
          validationResult: currentValidation as unknown as Record<string, unknown>,
          explanation,
          approvalStatus: 'PROPOSED',
          createdBy: actor,
        })
        .returning();
      return res.json({
        request: aiRow,
        structured,
        validation: currentValidation,
        proposed: null,
      });
    }

    // Branch 3: Repair Timetable
    const constraints = toSolverConstraints(structured);
    if (structured.action === 'REPAIR_TIMETABLE') {
      const targetFac = structured.unavailableFaculty[0];
      const repairOutcome = repairTimetable(domain, baseSessions, {
        unavailableFacultyId: targetFac?.facultyId,
        unavailableDays: targetFac?.days,
        unavailablePeriods: targetFac?.periods,
        preferAlternativeFaculty: true,
        constraints,
      });

      const [job] = await db
        .insert(generationJobs)
        .values({
          termId: domain.termId,
          status: repairOutcome.result.validation.isValid ? 'COMPLETED' : 'INFEASIBLE',
          scope: structured.scope,
          parameters: structured as unknown as Record<string, unknown>,
          qualityScore: repairOutcome.result.score.totalScore,
          alternativeCount: 1,
          diagnostics: repairOutcome.result.diagnostics as unknown as Record<string, unknown>,
          durationMs: repairOutcome.result.diagnostics.elapsedMs,
          createdBy: actor,
          completedAt: new Date(),
        })
        .returning();

      const proposed = await createVersionSnapshot({
        termId: domain.termId,
        label: `AI Copilot Repair Proposal`,
        status: 'DRAFT',
        source: 'AI_COPILOT',
        parentVersionId: baseVersion?.id ?? null,
        generationJobId: job.id,
        sessions: repairOutcome.result.sessions,
        createdBy: actor,
        changeDescription: `AI Repair: ${repairOutcome.summary.join(' ')}`,
      });

      const explanation = await generateCopilotExplanation(
        parsed.data.prompt,
        structured,
        proposed.validation,
        proposed.score.totalScore,
        domain,
        repairOutcome.summary
      );

      const [aiRow] = await db
        .insert(aiScheduleRequests)
        .values({
          termId: domain.termId,
          prompt: parsed.data.prompt,
          structuredParams: structured as unknown as Record<string, unknown>,
          solverStatus: repairOutcome.result.diagnostics.status,
          proposedVersionId: proposed.version.id,
          generationJobId: job.id,
          validationResult: proposed.validation as unknown as Record<string, unknown>,
          explanation,
          approvalStatus: proposed.validation.isValid ? 'PROPOSED' : 'INFEASIBLE',
          createdBy: actor,
        })
        .returning();

      return res.status(201).json({
        request: aiRow,
        structured,
        proposed,
        repairSummary: repairOutcome.summary,
      });
    }

    // Branch 4: Generate Timetable via real Solver
    const alternatives = generateAlternatives(domain, baseSessions, constraints, 2);
    const best = alternatives[0];

    const [job] = await db
      .insert(generationJobs)
      .values({
        termId: domain.termId,
        status: best.validation.isValid ? 'COMPLETED' : 'INFEASIBLE',
        scope: structured.scope,
        parameters: structured as unknown as Record<string, unknown>,
        qualityScore: best.score.totalScore,
        alternativeCount: alternatives.length,
        diagnostics: best.diagnostics as unknown as Record<string, unknown>,
        durationMs: best.diagnostics.elapsedMs,
        createdBy: actor,
        completedAt: new Date(),
      })
      .returning();

    const proposed = await createVersionSnapshot({
      termId: domain.termId,
      label: `AI Copilot Proposal (${structured.month}/${structured.year})`,
      status: 'DRAFT',
      source: 'AI_COPILOT',
      parentVersionId: baseVersion?.id ?? null,
      generationJobId: job.id,
      sessions: best.sessions,
      createdBy: actor,
      changeDescription: `AI Copilot generated schedule: ${structured.reasoningSummary}`,
    });

    const explanation = await generateCopilotExplanation(
      parsed.data.prompt,
      structured,
      proposed.validation,
      proposed.score.totalScore,
      domain,
      best.diagnostics.infeasibilityReasons
    );

    const [aiRow] = await db
      .insert(aiScheduleRequests)
      .values({
        termId: domain.termId,
        prompt: parsed.data.prompt,
        structuredParams: structured as unknown as Record<string, unknown>,
        solverStatus: best.diagnostics.status,
        proposedVersionId: proposed.version.id,
        generationJobId: job.id,
        validationResult: proposed.validation as unknown as Record<string, unknown>,
        explanation,
        approvalStatus: proposed.validation.isValid ? 'PROPOSED' : 'INFEASIBLE',
        createdBy: actor,
      })
      .returning();

    res.status(201).json({
      request: aiRow,
      structured,
      proposed,
    });
  } catch (err) {
    console.error('AI Copilot error:', err);
    res.status(500).json({
      error:
        err instanceof Error
          ? err.message
          : 'AI Schedule Copilot could not process your request.',
    });
  }
});

apiRouter.post('/ai/requests/:id/approve', async (req: AuthRequest, res) => {
  try {
    const [aiReq] = await db
      .select()
      .from(aiScheduleRequests)
      .where(eq(aiScheduleRequests.id, req.params.id));
    if (!aiReq) return res.status(404).json({ error: 'AI request not found.' });

    if (aiReq.proposedVersionId) {
      const sessions = await loadVersionSessions(aiReq.proposedVersionId);
      const domain = await loadSchedulingDomainFromDb(aiReq.termId);
      const validation = validateTimetable(domain, sessions);
      if (!validation.isValid) {
        return res.status(422).json({
          error: 'Cannot approve infeasible AI proposal with hard conflicts.',
          validation,
        });
      }
      await db
        .update(timetableVersions)
        .set({
          status: 'APPROVED',
          approvedBy: req.user?.email || 'admin@campusgrid.edu',
        })
        .where(eq(timetableVersions.id, aiReq.proposedVersionId));
    }

    const [updated] = await db
      .update(aiScheduleRequests)
      .set({ approvalStatus: 'APPROVED' })
      .where(eq(aiScheduleRequests.id, aiReq.id))
      .returning();

    await logAudit(req.user?.email || 'admin', 'APPROVE_AI_PROPOSAL', 'ai_schedule_request', aiReq.id);
    res.json({ request: updated });
  } catch {
    res.status(500).json({ error: 'Failed to approve AI proposal.' });
  }
});

apiRouter.post('/ai/requests/:id/reject', async (req: AuthRequest, res) => {
  try {
    const [aiReq] = await db
      .select()
      .from(aiScheduleRequests)
      .where(eq(aiScheduleRequests.id, req.params.id));
    if (!aiReq) return res.status(404).json({ error: 'AI request not found.' });

    if (aiReq.proposedVersionId) {
      await db
        .update(timetableVersions)
        .set({ status: 'ARCHIVED' })
        .where(eq(timetableVersions.id, aiReq.proposedVersionId));
    }
    const [updated] = await db
      .update(aiScheduleRequests)
      .set({ approvalStatus: 'REJECTED' })
      .where(eq(aiScheduleRequests.id, aiReq.id))
      .returning();
    res.json({ request: updated });
  } catch {
    res.status(500).json({ error: 'Failed to discard AI proposal.' });
  }
});

// ============================================================================
// EXCEL IMPORT & EXPORT
// ============================================================================
apiRouter.get('/imports/template/:entity', async (req: AuthRequest, res) => {
  const entity = req.params.entity as TemplateEntityKey;
  if (!TEMPLATE_DEFINITIONS[entity]) {
    return res.status(400).json({ error: 'Unknown Excel template entity.' });
  }
  try {
    const buffer = await generateTemplateWorkbook(entity);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${TEMPLATE_DEFINITIONS[entity].fileName}"`
    );
    res.send(buffer);
  } catch {
    res.status(500).json({ error: 'Failed to generate Excel template.' });
  }
});

apiRouter.post('/imports/preview', upload.single('file'), async (req: AuthRequest, res) => {
  const entity = String(req.body.entityType || '') as TemplateEntityKey;
  if (!TEMPLATE_DEFINITIONS[entity]) {
    return res.status(400).json({ error: 'Invalid entityType for import.' });
  }
  if (!req.file) {
    return res.status(400).json({ error: 'No Excel (.xlsx) file uploaded.' });
  }

  try {
    const parsed = await parseExcelBuffer(req.file.buffer);
    const [depts, progs, groups, subjs, facs, allRooms] = await Promise.all([
      db.select().from(departments),
      db.select().from(academicPrograms),
      db.select().from(studentGroups),
      db.select().from(subjects),
      db.select().from(faculty),
      db.select().from(rooms),
    ]);

    const deptByCode = new Map(depts.map((d) => [d.code.toUpperCase(), d]));
    const progByCode = new Map(progs.map((p) => [p.code.toUpperCase(), p]));
    const groupByName = new Map(groups.map((g) => [g.name.toUpperCase(), g]));
    const subjByCode = new Map(subjs.map((s) => [s.code.toUpperCase(), s]));
    const facByCode = new Map(facs.map((f) => [f.employeeCode.toUpperCase(), f]));
    const roomByCode = new Map(allRooms.map((r) => [r.code.toUpperCase(), r]));

    const seenKeys = new Set<string>();
    const validatedRows = parsed.rows.map((row, idx) => {
      const errors: string[] = [];
      let isDuplicate = false;

      if (entity === 'Departments') {
        const code = (row.code || '').toUpperCase();
        if (!code || !row.name) errors.push('Missing code or name');
        if (deptByCode.has(code) || seenKeys.has(code)) {
          isDuplicate = true;
          errors.push(`Duplicate department code "${code}"`);
        }
        seenKeys.add(code);
      } else if (entity === 'Rooms') {
        const code = (row.code || '').toUpperCase();
        const cap = Number(row.capacity);
        if (!code || !row.name) errors.push('Missing room code or name');
        if (!Number.isFinite(cap) || cap < 5) errors.push('Capacity must be >= 5');
        if (roomByCode.has(code) || seenKeys.has(code)) {
          isDuplicate = true;
          errors.push(`Duplicate room code "${code}"`);
        }
        seenKeys.add(code);
      } else if (entity === 'Faculty') {
        const code = (row.employee_code || '').toUpperCase();
        const dCode = (row.department_code || '').toUpperCase();
        if (!code || !row.name || !row.email) errors.push('Missing employee_code, name, or email');
        if (!deptByCode.has(dCode)) errors.push(`Unknown department_code "${dCode}"`);
        if (facByCode.has(code) || seenKeys.has(code)) {
          isDuplicate = true;
          errors.push(`Duplicate employee_code "${code}"`);
        }
        seenKeys.add(code);
      } else if (entity === 'Subjects') {
        const code = (row.code || '').toUpperCase();
        const dCode = (row.department_code || '').toUpperCase();
        if (!code || !row.name) errors.push('Missing subject code or name');
        if (!deptByCode.has(dCode)) errors.push(`Unknown department_code "${dCode}"`);
        if (subjByCode.has(code) || seenKeys.has(code)) {
          isDuplicate = true;
          errors.push(`Duplicate subject code "${code}"`);
        }
        seenKeys.add(code);
      } else if (entity === 'AcademicPrograms') {
        const code = (row.code || '').toUpperCase();
        const dCode = (row.department_code || '').toUpperCase();
        if (!code || !row.name) errors.push('Missing program code or name');
        if (!deptByCode.has(dCode)) errors.push(`Unknown department_code "${dCode}"`);
        if (progByCode.has(code) || seenKeys.has(code)) isDuplicate = true;
        seenKeys.add(code);
      } else if (entity === 'StudentGroups') {
        const gName = (row.name || '').toUpperCase();
        const dCode = (row.department_code || '').toUpperCase();
        const pCode = (row.program_code || '').toUpperCase();
        if (!gName) errors.push('Missing group name');
        if (!deptByCode.has(dCode)) errors.push(`Unknown department_code "${dCode}"`);
        if (!progByCode.has(pCode)) errors.push(`Unknown program_code "${pCode}"`);
        if (groupByName.has(gName) || seenKeys.has(gName)) isDuplicate = true;
        seenKeys.add(gName);
      } else if (entity === 'CourseAssignments') {
        const gName = (row.student_group_name || '').toUpperCase();
        const sCode = (row.subject_code || '').toUpperCase();
        const fCode = (row.faculty_employee_code || '').toUpperCase();
        const ppw = Number(row.periods_per_week);
        const pat = (row.session_pattern || '')
          .split(',')
          .map((n) => Number(n.trim()))
          .filter((n) => Number.isFinite(n) && n > 0);
        if (!groupByName.has(gName)) errors.push(`Unknown student_group_name "${gName}"`);
        if (!subjByCode.has(sCode)) errors.push(`Unknown subject_code "${sCode}"`);
        if (!facByCode.has(fCode)) errors.push(`Unknown faculty_employee_code "${fCode}"`);
        if (pat.reduce((a, b) => a + b, 0) !== ppw) {
          errors.push(`Pattern sum does not match periods_per_week (${ppw})`);
        }
      }

      return {
        rowNumber: idx + 2,
        data: row,
        isValid: errors.length === 0,
        isDuplicate,
        errors,
      };
    });

    res.json({
      entityType: entity,
      fileName: req.file.originalname,
      headers: parsed.headers,
      expectedColumns: TEMPLATE_DEFINITIONS[entity].columns,
      totalRows: validatedRows.length,
      validCount: validatedRows.filter((r) => r.isValid).length,
      invalidCount: validatedRows.filter((r) => !r.isValid).length,
      rows: validatedRows,
    });
  } catch {
    res.status(400).json({ error: 'Unable to parse Excel (.xlsx) workbook.' });
  }
});

apiRouter.post('/imports/confirm', async (req: AuthRequest, res) => {
  const schema = z.object({
    entityType: z.string(),
    fileName: z.string(),
    rows: z.array(z.record(z.string(), z.string())),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid import payload.' });

  try {
    const entity = parsed.data.entityType as TemplateEntityKey;
    const [terms, depts, progs, groups, subjs, facs] = await Promise.all([
      db.select().from(academicTerms),
      db.select().from(departments),
      db.select().from(academicPrograms),
      db.select().from(studentGroups),
      db.select().from(subjects),
      db.select().from(faculty),
    ]);
    const activeTerm = terms.find((t) => t.isActive) ?? terms[0];
    const deptByCode = new Map(depts.map((d) => [d.code.toUpperCase(), d]));
    const progByCode = new Map(progs.map((p) => [p.code.toUpperCase(), p]));
    const groupByName = new Map(groups.map((g) => [g.name.toUpperCase(), g]));
    const subjByCode = new Map(subjs.map((s) => [s.code.toUpperCase(), s]));
    const facByCode = new Map(facs.map((f) => [f.employeeCode.toUpperCase(), f]));

    let inserted = 0;
    await db.transaction(async (tx) => {
      for (const row of parsed.data.rows) {
        if (entity === 'Departments') {
          await tx.insert(departments).values({
            code: row.code.toUpperCase().trim(),
            name: row.name.trim(),
            headName: row.head_name?.trim() || null,
          });
          inserted++;
        } else if (entity === 'Rooms') {
          const dept = row.department_code
            ? deptByCode.get(row.department_code.toUpperCase())
            : null;
          await tx.insert(rooms).values({
            code: row.code.toUpperCase().trim(),
            name: row.name.trim(),
            building: row.building?.trim() || 'Main Academic Block',
            roomType: row.room_type?.trim() || 'CLASSROOM',
            capacity: Number(row.capacity) || 60,
            equipment: (row.equipment || '')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            departmentId: dept?.id ?? null,
            isAvailable: true,
          });
          inserted++;
        } else if (entity === 'Faculty') {
          const dept = deptByCode.get((row.department_code || '').toUpperCase());
          if (!dept) throw new Error(`Unknown department ${row.department_code}`);
          const [fac] = await tx
            .insert(faculty)
            .values({
              employeeCode: row.employee_code.toUpperCase().trim(),
              name: row.name.trim(),
              email: row.email.trim(),
              departmentId: dept.id,
              designation: row.designation?.trim() || 'Assistant Professor',
              maxWeeklyPeriods: Number(row.max_weekly_periods) || 18,
              isActive: true,
            })
            .returning();
          const availRows = [];
          for (let d = 1; d <= 6; d++) {
            for (const p of [1, 2, 3, 4, 6, 7, 8]) {
              availRows.push({ facultyId: fac.id, dayOfWeek: d, periodNumber: p, status: 'AVAILABLE' });
            }
          }
          await tx.insert(facultyAvailability).values(availRows);
          inserted++;
        } else if (entity === 'Subjects') {
          const dept = deptByCode.get((row.department_code || '').toUpperCase());
          if (!dept) throw new Error(`Unknown department ${row.department_code}`);
          await tx.insert(subjects).values({
            departmentId: dept.id,
            code: row.code.toUpperCase().trim(),
            name: row.name.trim(),
            sessionType: row.session_type?.trim() || 'THEORY',
            weeklyHours: Number(row.weekly_hours) || 3,
            preferredRoomType: row.preferred_room_type?.trim() || 'CLASSROOM',
            requiredEquipment: (row.required_equipment || '')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
          });
          inserted++;
        } else if (entity === 'AcademicPrograms') {
          const dept = deptByCode.get((row.department_code || '').toUpperCase());
          if (!dept) throw new Error(`Unknown department ${row.department_code}`);
          await tx.insert(academicPrograms).values({
            departmentId: dept.id,
            code: row.code.toUpperCase().trim(),
            name: row.name.trim(),
            degreeLevel: row.degree_level?.trim() || 'Undergraduate',
            durationSemesters: Number(row.duration_semesters) || 8,
          });
          inserted++;
        } else if (entity === 'StudentGroups' && activeTerm) {
          const dept = deptByCode.get((row.department_code || '').toUpperCase());
          const prog = progByCode.get((row.program_code || '').toUpperCase());
          if (!dept || !prog) throw new Error('Invalid department or program code');
          await tx.insert(studentGroups).values({
            departmentId: dept.id,
            programId: prog.id,
            termId: activeTerm.id,
            semester: Number(row.semester) || 1,
            section: row.section?.trim() || 'A',
            name: row.name.trim(),
            studentCount: Number(row.student_count) || 55,
          });
          inserted++;
        } else if (entity === 'CourseAssignments' && activeTerm) {
          const grp = groupByName.get((row.student_group_name || '').toUpperCase());
          const sub = subjByCode.get((row.subject_code || '').toUpperCase());
          const fac = facByCode.get((row.faculty_employee_code || '').toUpperCase());
          if (!grp || !sub || !fac) throw new Error('Invalid group, subject, or faculty code');
          const pat = (row.session_pattern || '1,1,1')
            .split(',')
            .map((n) => Number(n.trim()))
            .filter((n) => n > 0);
          await tx.insert(courseAssignments).values({
            termId: activeTerm.id,
            studentGroupId: grp.id,
            subjectId: sub.id,
            facultyId: fac.id,
            periodsPerWeek: Number(row.periods_per_week) || pat.reduce((a, b) => a + b, 0),
            sessionPattern: pat,
            preferredRoomType: row.preferred_room_type?.trim() || sub.preferredRoomType,
            requiredEquipment: sub.requiredEquipment,
          });
          inserted++;
        }
      }
    });

    const actor = req.user?.email || 'admin@campusgrid.edu';
    const [job] = await db
      .insert(importJobs)
      .values({
        entityType: entity,
        fileName: parsed.data.fileName,
        status: 'COMMITTED',
        totalRows: parsed.data.rows.length,
        validRows: inserted,
        invalidRows: 0,
        summary: { inserted },
        createdBy: actor,
      })
      .returning();

    await logAudit(actor, 'IMPORT_EXCEL_COMMIT', 'import_job', job.id, { entity, inserted });
    res.status(201).json({ job, inserted });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Transactional Excel import failed.',
    });
  }
});

apiRouter.get('/timetables/:id/export/excel', async (req: AuthRequest, res) => {
  try {
    const [version] = await db
      .select()
      .from(timetableVersions)
      .where(eq(timetableVersions.id, req.params.id));
    if (!version) return res.status(404).json({ error: 'Version not found.' });

    const [terms, depts, groups, subjs, facs, roomList, slots, sessions] = await Promise.all([
      db.select().from(academicTerms),
      db.select().from(departments),
      db.select().from(studentGroups),
      db.select().from(subjects),
      db.select().from(faculty),
      db.select().from(rooms),
      db.select().from(timeSlots),
      loadVersionSessions(version.id),
    ]);

    const term = terms.find((t) => t.id === version.termId);
    const deptMap = new Map(depts.map((d) => [d.id, d]));
    const groupMap = new Map(groups.map((g) => [g.id, g]));
    const subjMap = new Map(subjs.map((s) => [s.id, s]));
    const facMap = new Map(facs.map((f) => [f.id, f]));
    const roomMap = new Map(roomList.map((r) => [r.id, r]));
    const slotMap = new Map(slots.map((s) => [s.periodNumber, s]));
    const dayNames = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

    const exportRows = sessions
      .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startPeriod - b.startPeriod)
      .map((s) => {
        const grp = groupMap.get(s.studentGroupId);
        const dept = grp ? deptMap.get(grp.departmentId) : undefined;
        const sub = subjMap.get(s.subjectId);
        const fac = facMap.get(s.facultyId);
        const rm = roomMap.get(s.roomId);
        const startSlot = slotMap.get(s.startPeriod);
        const endSlot = slotMap.get(s.startPeriod + s.duration - 1);
        return {
          dayName: dayNames[s.dayOfWeek] || `Day ${s.dayOfWeek}`,
          periodLabel:
            s.duration > 1 ? `P${s.startPeriod}–P${s.startPeriod + s.duration - 1}` : `P${s.startPeriod}`,
          timeRange:
            startSlot && endSlot ? `${startSlot.startTime}–${endSlot.endTime}` : '',
          groupName: grp?.name ?? '',
          departmentName: dept?.name ?? '',
          subjectCode: sub?.code ?? '',
          subjectName: sub?.name ?? '',
          facultyName: fac?.name ?? '',
          roomCode: rm?.code ?? '',
          sessionType: s.sessionType,
          duration: s.duration,
          isLocked: s.isLocked,
        };
      });

    const buffer = await exportTimetableToExcelBuffer({
      versionLabel: `v${version.versionNumber} ${version.label}`,
      termName: term?.name ?? 'Academic Term',
      sessions: exportRows,
    });

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="CAMPUSGRID_v${version.versionNumber}.xlsx"`
    );
    res.send(buffer);
  } catch {
    res.status(500).json({ error: 'Failed to export timetable workbook.' });
  }
});
