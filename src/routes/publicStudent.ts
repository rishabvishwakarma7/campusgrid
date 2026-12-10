import { Router } from 'express';
import { desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  academicPrograms,
  academicTerms,
  calendarExceptions,
  departments,
  faculty,
  rooms,
  studentGroups,
  subjects,
  timeSlots,
  timetableVersions,
} from '../db/schema.ts';
import { ensureCollegeSeeded } from '../db/seed.ts';
import { loadVersionSessions } from '../optimizer/dataLoader.ts';

export const publicStudentRouter = Router();

publicStudentRouter.get('/student-timetable', async (_req, res) => {
  try {
    await ensureCollegeSeeded();
    const terms = await db.select().from(academicTerms);
    const activeTerm = terms.find((t) => t.isActive) ?? terms[0];
    if (!activeTerm) {
      return res.status(404).json({ error: 'No active academic term configured.' });
    }

    const versions = await db
      .select()
      .from(timetableVersions)
      .where(eq(timetableVersions.termId, activeTerm.id))
      .orderBy(desc(timetableVersions.versionNumber));

    const publishedVersion =
      versions.find((v) => v.status === 'PUBLISHED') ??
      versions.find((v) => v.status === 'APPROVED') ??
      null;

    if (!publishedVersion) {
      return res.json({
        published: false,
        term: activeTerm,
        version: null,
        departments: [],
        programs: [],
        studentGroups: [],
        subjects: [],
        faculty: [],
        rooms: [],
        timeSlots: [],
        sessions: [],
        calendarExceptions: [],
      });
    }

    const [depts, progs, groups, subjList, facList, roomList, slotList, exceptions, sessions] =
      await Promise.all([
        db.select().from(departments),
        db.select().from(academicPrograms),
        db.select().from(studentGroups),
        db.select().from(subjects),
        db.select().from(faculty),
        db.select().from(rooms),
        db.select().from(timeSlots),
        db.select().from(calendarExceptions),
        loadVersionSessions(publishedVersion.id),
      ]);

    res.json({
      published: true,
      term: {
        id: activeTerm.id,
        name: activeTerm.name,
        academicYear: activeTerm.academicYear,
        startDate: activeTerm.startDate,
        endDate: activeTerm.endDate,
        workingDays: activeTerm.workingDays,
      },
      version: {
        id: publishedVersion.id,
        versionNumber: publishedVersion.versionNumber,
        label: publishedVersion.label,
        status: publishedVersion.status,
        publishedAt: publishedVersion.publishedAt,
      },
      departments: depts.map((d) => ({
        id: d.id,
        code: d.code,
        name: d.name,
        headName: d.headName,
      })),
      programs: progs.map((p) => ({
        id: p.id,
        departmentId: p.departmentId,
        code: p.code,
        name: p.name,
      })),
      studentGroups: groups.map((g) => ({
        id: g.id,
        departmentId: g.departmentId,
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
        sessionType: s.sessionType,
      })),
      faculty: facList.map((f) => ({
        id: f.id,
        name: f.name,
        departmentId: f.departmentId,
        designation: f.designation,
      })),
      rooms: roomList.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        building: r.building,
        roomType: r.roomType,
      })),
      timeSlots: slotList.sort((a, b) => a.sortOrder - b.sortOrder),
      sessions: sessions.map((s) => ({
        id: s.id,
        studentGroupId: s.studentGroupId,
        subjectId: s.subjectId,
        facultyId: s.facultyId,
        roomId: s.roomId,
        dayOfWeek: s.dayOfWeek,
        startPeriod: s.startPeriod,
        duration: s.duration,
        sessionType: s.sessionType,
      })),
      calendarExceptions: exceptions.map((e) => ({
        id: e.id,
        date: e.date,
        title: e.title,
        exceptionType: e.exceptionType,
        affectsAll: e.affectsAll,
        departmentId: e.departmentId,
        notes: e.notes,
      })),
    });
  } catch (err) {
    console.error('Public student timetable error:', err);
    res.status(500).json({ error: 'Unable to load published student timetable.' });
  }
});
