import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  academicTerms,
  courseAssignments,
  faculty,
  facultyAvailability,
  facultySubjects,
  rooms,
  studentGroups,
  subjects,
  timeSlots,
  timetableSessions,
} from '../db/schema.ts';
import {
  AvailabilityStatus,
  LockScope,
  RoomType,
  SchedulingDomain,
  SessionPlacement,
  SessionType,
} from './domain.ts';

export async function loadSchedulingDomainFromDb(termId?: string): Promise<SchedulingDomain> {
  const allTerms = await db.select().from(academicTerms);
  const activeTerm = termId
    ? allTerms.find((t) => t.id === termId) ?? allTerms[0]
    : allTerms.find((t) => t.isActive) ?? allTerms[0];

  if (!activeTerm) {
    throw new Error('No academic term found in database.');
  }

  const [slots, groups, subjList, facList, facSubs, facAvails, roomList, assignments] =
    await Promise.all([
      db.select().from(timeSlots),
      db.select().from(studentGroups).where(eq(studentGroups.termId, activeTerm.id)),
      db.select().from(subjects),
      db.select().from(faculty),
      db.select().from(facultySubjects),
      db.select().from(facultyAvailability),
      db.select().from(rooms),
      db.select().from(courseAssignments).where(eq(courseAssignments.termId, activeTerm.id)),
    ]);

  const subsByFaculty = new Map<string, string[]>();
  for (const fs of facSubs) {
    subsByFaculty.set(fs.facultyId, [...(subsByFaculty.get(fs.facultyId) ?? []), fs.subjectId]);
  }

  const availByFaculty = new Map<string, Record<string, AvailabilityStatus>>();
  for (const fa of facAvails) {
    const rec = availByFaculty.get(fa.facultyId) ?? {};
    rec[`${fa.dayOfWeek}:${fa.periodNumber}`] = fa.status as AvailabilityStatus;
    availByFaculty.set(fa.facultyId, rec);
  }

  return {
    termId: activeTerm.id,
    workingDays: activeTerm.workingDays,
    timeSlots: slots
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((s) => ({
        periodNumber: s.periodNumber,
        label: s.label,
        startTime: s.startTime,
        endTime: s.endTime,
        isBreak: s.isBreak,
        isAfternoon: s.isAfternoon,
      })),
    studentGroups: groups.map((g) => ({
      id: g.id,
      departmentId: g.departmentId,
      departmentCode: g.name.split('-')[0] ?? '',
      programId: g.programId,
      semester: g.semester,
      section: g.section,
      name: g.name,
      studentCount: g.studentCount,
    })),
    subjects: subjList.map((s) => ({
      id: s.id,
      departmentId: s.departmentId,
      code: s.code,
      name: s.name,
      sessionType: s.sessionType as SessionType,
      weeklyHours: s.weeklyHours,
      preferredRoomType: s.preferredRoomType as RoomType,
      requiredEquipment: s.requiredEquipment ?? [],
    })),
    faculty: facList.map((f) => ({
      id: f.id,
      employeeCode: f.employeeCode,
      name: f.name,
      email: f.email,
      departmentId: f.departmentId,
      maxWeeklyPeriods: f.maxWeeklyPeriods,
      isActive: f.isActive,
      qualifiedSubjectIds: subsByFaculty.get(f.id) ?? [],
      availability: availByFaculty.get(f.id) ?? {},
    })),
    rooms: roomList.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      roomType: r.roomType as RoomType,
      capacity: r.capacity,
      equipment: r.equipment ?? [],
      departmentId: r.departmentId,
      isAvailable: r.isAvailable,
    })),
    courseAssignments: assignments.map((a) => ({
      id: a.id,
      studentGroupId: a.studentGroupId,
      subjectId: a.subjectId,
      facultyId: a.facultyId,
      periodsPerWeek: a.periodsPerWeek,
      sessionPattern: a.sessionPattern,
      preferredRoomType: a.preferredRoomType as RoomType,
      requiredEquipment: a.requiredEquipment ?? [],
    })),
  };
}

export async function loadVersionSessions(versionId: string): Promise<SessionPlacement[]> {
  const rows = await db
    .select()
    .from(timetableSessions)
    .where(eq(timetableSessions.versionId, versionId));
  return rows.map((r) => ({
    id: r.id,
    courseAssignmentId: r.courseAssignmentId,
    studentGroupId: r.studentGroupId,
    subjectId: r.subjectId,
    facultyId: r.facultyId,
    roomId: r.roomId,
    dayOfWeek: r.dayOfWeek,
    startPeriod: r.startPeriod,
    duration: r.duration,
    sessionType: r.sessionType as SessionType,
    isLocked: r.isLocked,
    lockScope: (r.lockScope as LockScope | null) ?? null,
    notes: r.notes,
  }));
}
