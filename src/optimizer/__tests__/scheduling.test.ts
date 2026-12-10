import { describe, expect, it } from 'vitest';
import { SchedulingDomain, SessionPlacement } from '../domain.ts';
import { repairTimetable } from '../repair.ts';
import { generateAlternatives, solveTimetable } from '../solver.ts';
import { validateTimetable } from '../validator.ts';
import { generateTemplateWorkbook, parseExcelBuffer } from '../../services/excelService.ts';

function buildTestDomain(): SchedulingDomain {
  return {
    termId: 'term-1',
    workingDays: [1, 2, 3, 4, 5, 6],
    timeSlots: [
      { periodNumber: 1, label: 'P1', startTime: '08:30', endTime: '09:30', isBreak: false, isAfternoon: false },
      { periodNumber: 2, label: 'P2', startTime: '09:30', endTime: '10:30', isBreak: false, isAfternoon: false },
      { periodNumber: 3, label: 'P3', startTime: '10:30', endTime: '11:30', isBreak: false, isAfternoon: false },
      { periodNumber: 4, label: 'P4', startTime: '11:30', endTime: '12:30', isBreak: false, isAfternoon: false },
      { periodNumber: 5, label: 'Lunch', startTime: '12:30', endTime: '13:15', isBreak: true, isAfternoon: false },
      { periodNumber: 6, label: 'P5', startTime: '13:15', endTime: '14:15', isBreak: false, isAfternoon: true },
      { periodNumber: 7, label: 'P6', startTime: '14:15', endTime: '15:15', isBreak: false, isAfternoon: true },
      { periodNumber: 8, label: 'P7', startTime: '15:15', endTime: '16:15', isBreak: false, isAfternoon: true },
    ],
    studentGroups: [
      {
        id: 'grp-cs5',
        departmentId: 'dept-cs',
        departmentCode: 'CSE',
        programId: 'prog-cs',
        semester: 5,
        section: 'A',
        name: 'CSE-S5-A',
        studentCount: 55,
      },
      {
        id: 'grp-cy5',
        departmentId: 'dept-cyb',
        departmentCode: 'CYB',
        programId: 'prog-cyb',
        semester: 5,
        section: 'A',
        name: 'CYB-S5-A',
        studentCount: 50,
      },
    ],
    subjects: [
      {
        id: 'sub-java',
        departmentId: 'dept-cs',
        code: 'CS501',
        name: 'Java',
        sessionType: 'THEORY',
        weeklyHours: 4,
        preferredRoomType: 'CLASSROOM',
        requiredEquipment: ['Projector'],
      },
      {
        id: 'sub-net',
        departmentId: 'dept-cyb',
        code: 'CY501',
        name: 'Networks',
        sessionType: 'THEORY',
        weeklyHours: 4,
        preferredRoomType: 'CLASSROOM',
        requiredEquipment: ['Projector'],
      },
      {
        id: 'sub-seclab',
        departmentId: 'dept-cyb',
        code: 'CY503L',
        name: 'Security Lab',
        sessionType: 'PRACTICAL',
        weeklyHours: 4,
        preferredRoomType: 'COMPUTER_LAB',
        requiredEquipment: ['Workstations'],
      },
    ],
    faculty: [
      {
        id: 'fac-sharma',
        employeeCode: 'FAC-101',
        name: 'Prof. Sharma',
        email: 'sharma@campusgrid.edu',
        departmentId: 'dept-cs',
        maxWeeklyPeriods: 18,
        isActive: true,
        qualifiedSubjectIds: ['sub-java', 'sub-net'],
        availability: {},
      },
      {
        id: 'fac-patel',
        employeeCode: 'FAC-202',
        name: 'Prof. Patel',
        email: 'patel@campusgrid.edu',
        departmentId: 'dept-cyb',
        maxWeeklyPeriods: 18,
        isActive: true,
        qualifiedSubjectIds: ['sub-seclab', 'sub-net'],
        availability: {},
      },
    ],
    rooms: [
      {
        id: 'rm-101',
        code: 'CR-101',
        name: 'Room 101',
        roomType: 'CLASSROOM',
        capacity: 60,
        equipment: ['Projector'],
        departmentId: 'dept-cs',
        isAvailable: true,
      },
      {
        id: 'rm-102',
        code: 'CR-102',
        name: 'Room 102',
        roomType: 'CLASSROOM',
        capacity: 60,
        equipment: ['Projector'],
        departmentId: 'dept-cyb',
        isAvailable: true,
      },
      {
        id: 'rm-lab1',
        code: 'CLAB-1',
        name: 'Computer Lab 1',
        roomType: 'COMPUTER_LAB',
        capacity: 60,
        equipment: ['Workstations'],
        departmentId: null,
        isAvailable: true,
      },
    ],
    courseAssignments: [
      {
        id: 'ca-1',
        studentGroupId: 'grp-cs5',
        subjectId: 'sub-java',
        facultyId: 'fac-sharma',
        periodsPerWeek: 4,
        sessionPattern: [1, 1, 1, 1],
        preferredRoomType: 'CLASSROOM',
        requiredEquipment: ['Projector'],
      },
      {
        id: 'ca-2',
        studentGroupId: 'grp-cy5',
        subjectId: 'sub-net',
        facultyId: 'fac-sharma',
        periodsPerWeek: 4,
        sessionPattern: [1, 1, 1, 1],
        preferredRoomType: 'CLASSROOM',
        requiredEquipment: ['Projector'],
      },
      {
        id: 'ca-3',
        studentGroupId: 'grp-cy5',
        subjectId: 'sub-seclab',
        facultyId: 'fac-patel',
        periodsPerWeek: 4,
        sessionPattern: [2, 2],
        preferredRoomType: 'COMPUTER_LAB',
        requiredEquipment: ['Workstations'],
      },
    ],
  };
}

describe('CAMPUSGRID Optimization Solver & Independent Validator', () => {
  it('generates a conflict-free schedule respecting shared faculty and 2-period consecutive labs', () => {
    const domain = buildTestDomain();
    const res = solveTimetable(domain, [], { scope: 'ENTIRE_COLLEGE' });

    expect(res.validation.isValid).toBe(true);
    expect(res.validation.hardConflictCount).toBe(0);
    expect(res.score.totalScore).toBeGreaterThan(50);

    const labSessions = res.sessions.filter((s) => s.subjectId === 'sub-seclab');
    expect(labSessions.length).toBe(2);
    expect(labSessions.every((s) => s.duration === 2 && s.roomId === 'rm-lab1')).toBe(true);
  });

  it('preserves locked sessions untouched during re-optimization', () => {
    const domain = buildTestDomain();
    const lockedSession: SessionPlacement = {
      id: 'locked-1',
      courseAssignmentId: 'ca-1',
      studentGroupId: 'grp-cs5',
      subjectId: 'sub-java',
      facultyId: 'fac-sharma',
      roomId: 'rm-101',
      dayOfWeek: 1,
      startPeriod: 1,
      duration: 1,
      sessionType: 'THEORY',
      isLocked: true,
      lockScope: 'SESSION',
    };

    const res = solveTimetable(domain, [lockedSession], {
      preserveLockedSessions: true,
      keepSaturdayAfternoonFree: true,
    });

    expect(res.validation.isValid).toBe(true);
    expect(
      res.sessions.some(
        (s) =>
          s.studentGroupId === 'grp-cs5' &&
          s.subjectId === 'sub-java' &&
          s.dayOfWeek === 1 &&
          s.startPeriod === 1 &&
          s.isLocked
      )
    ).toBe(true);
  });

  it('detects faculty double booking, room capacity overflow, and break overlaps', () => {
    const domain = buildTestDomain();
    domain.rooms[0].capacity = 30; // smaller than 55 students

    const invalidSessions: SessionPlacement[] = [
      {
        id: 'bad-1',
        courseAssignmentId: 'ca-1',
        studentGroupId: 'grp-cs5',
        subjectId: 'sub-java',
        facultyId: 'fac-sharma',
        roomId: 'rm-101',
        dayOfWeek: 2,
        startPeriod: 1,
        duration: 1,
        sessionType: 'THEORY',
        isLocked: false,
      },
      {
        id: 'bad-2',
        courseAssignmentId: 'ca-2',
        studentGroupId: 'grp-cy5',
        subjectId: 'sub-net',
        facultyId: 'fac-sharma', // double booked at D2 P1
        roomId: 'rm-102',
        dayOfWeek: 2,
        startPeriod: 1,
        duration: 1,
        sessionType: 'THEORY',
        isLocked: false,
      },
      {
        id: 'bad-3',
        courseAssignmentId: 'ca-3',
        studentGroupId: 'grp-cy5',
        subjectId: 'sub-seclab',
        facultyId: 'fac-patel',
        roomId: 'rm-lab1',
        dayOfWeek: 3,
        startPeriod: 4,
        duration: 2, // crosses lunch break P5
        sessionType: 'PRACTICAL',
        isLocked: false,
      },
    ];

    const report = validateTimetable(domain, invalidSessions);
    expect(report.isValid).toBe(false);
    const types = new Set(report.conflicts.map((c) => c.type));
    expect(types.has('FACULTY_DOUBLE_BOOKING')).toBe(true);
    expect(types.has('ROOM_CAPACITY_EXCEEDED')).toBe(true);
    expect(types.has('CROSSES_BREAK')).toBe(true);
  });

  it('repairs unexpected faculty unavailability with minimal disruption', () => {
    const domain = buildTestDomain();
    const initial = solveTimetable(domain);
    expect(initial.validation.isValid).toBe(true);

    // Force a Thursday session for Prof. Sharma if none happened to land on Thursday
    const targetDay =
      initial.sessions.find((s) => s.facultyId === 'fac-sharma')?.dayOfWeek ?? 1;

    const repaired = repairTimetable(domain, initial.sessions, {
      unavailableFacultyId: 'fac-sharma',
      unavailableDays: [targetDay],
      preferAlternativeFaculty: true,
    });

    expect(repaired.result.validation.isValid).toBe(true);
    const remainingOnTargetDay = repaired.result.sessions.filter(
      (s) => s.facultyId === 'fac-sharma' && s.dayOfWeek === targetDay
    );
    expect(remainingOnTargetDay.length).toBe(0);
  });

  it('generates multiple scored timetable alternatives', () => {
    const domain = buildTestDomain();
    const alts = generateAlternatives(domain, [], { scope: 'ENTIRE_COLLEGE' }, 2);
    expect(alts.length).toBe(2);
    expect(alts[0].validation.isValid).toBe(true);
  });

  it('generates and parses valid Excel import templates', async () => {
    const buf = await generateTemplateWorkbook('Departments');
    const parsed = await parseExcelBuffer(buf);
    expect(parsed.headers).toEqual(['code', 'name', 'head_name']);
    expect(parsed.rows.length).toBe(1);
    expect(parsed.rows[0].code).toBe('AIML');
  });

  it('solves SIRT Bhopal Mon–Fri 08:30–03:00 timetable without crossing 11:50–12:30 Lunch', () => {
    const sirtDomain: SchedulingDomain = {
      termId: 'term-sirt',
      workingDays: [1, 2, 3, 4, 5],
      timeSlots: [
        { periodNumber: 1, label: 'Period I', startTime: '08:30', endTime: '09:20', isBreak: false, isAfternoon: false },
        { periodNumber: 2, label: 'Period II', startTime: '09:20', endTime: '10:10', isBreak: false, isAfternoon: false },
        { periodNumber: 3, label: 'Period III', startTime: '10:10', endTime: '11:00', isBreak: false, isAfternoon: false },
        { periodNumber: 4, label: 'Period IV', startTime: '11:00', endTime: '11:50', isBreak: false, isAfternoon: false },
        { periodNumber: 5, label: 'LUNCH', startTime: '11:50', endTime: '12:30', isBreak: true, isAfternoon: false },
        { periodNumber: 6, label: 'Period V', startTime: '12:30', endTime: '01:20', isBreak: false, isAfternoon: true },
        { periodNumber: 7, label: 'Period VI', startTime: '01:20', endTime: '02:10', isBreak: false, isAfternoon: true },
        { periodNumber: 8, label: 'Period VII', startTime: '02:10', endTime: '03:00', isBreak: false, isAfternoon: true },
      ],
      studentGroups: [
        { id: 'cy-a', departmentId: 'cy', departmentCode: 'CY', programId: 'btech-cy', semester: 5, section: 'A', name: 'CY-V A', studentCount: 58 },
        { id: 'al-a', departmentId: 'al', departmentCode: 'AL', programId: 'btech-al', semester: 5, section: 'A', name: 'AL-V A', studentCount: 60 },
      ],
      subjects: [
        { id: 'iot', departmentId: 'cy', code: 'IOT', name: 'Internet of Things', sessionType: 'THEORY', weeklyHours: 4, preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { id: 'ns', departmentId: 'cy', code: 'NS', name: 'Network Security', sessionType: 'THEORY', weeklyHours: 4, preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { id: 'ns-l', departmentId: 'cy', code: 'NS-L', name: 'Network Security Lab', sessionType: 'PRACTICAL', weeklyHours: 2, preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { id: 'nlp', departmentId: 'al', code: 'NLP', name: 'Natural Language Processing', sessionType: 'THEORY', weeklyHours: 4, preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { id: 'nlp-l', departmentId: 'al', code: 'NLP-L', name: 'NLP Practical Lab', sessionType: 'PRACTICAL', weeklyHours: 2, preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
      ],
      faculty: [
        { id: 'f-yogesh', employeeCode: 'SIRT-101', name: 'Prof. Yogesh Sahu', email: 'yogesh.sahu@sirtbhopal.edu', departmentId: 'cy', maxWeeklyPeriods: 18, isActive: true, qualifiedSubjectIds: ['iot'], availability: {} },
        { id: 'f-neha', employeeCode: 'SIRT-102', name: 'Prof. Neha Sharma', email: 'neha.sharma@sirtbhopal.edu', departmentId: 'cy', maxWeeklyPeriods: 18, isActive: true, qualifiedSubjectIds: ['ns', 'ns-l'], availability: {} },
        { id: 'f-shweta', employeeCode: 'SIRT-107', name: 'Dr. Shweta Singh', email: 'shweta.singh@sirtbhopal.edu', departmentId: 'al', maxWeeklyPeriods: 18, isActive: true, qualifiedSubjectIds: ['nlp', 'nlp-l'], availability: {} },
      ],
      rooms: [
        { id: 'cr-09', code: 'CR-09', name: 'Classroom CR-09', roomType: 'CLASSROOM', capacity: 65, equipment: ['Projector'], departmentId: 'cy', isAvailable: true },
        { id: 'cr-07', code: 'CR-07', name: 'Classroom CR-07', roomType: 'CLASSROOM', capacity: 65, equipment: ['Projector'], departmentId: 'al', isAvailable: true },
        { id: 'lab-5', code: 'Lab 5', name: 'Computer Lab 5', roomType: 'COMPUTER_LAB', capacity: 65, equipment: ['Workstations'], departmentId: null, isAvailable: true },
        { id: 'lab-8', code: 'Lab 8', name: 'Computer Lab 8', roomType: 'COMPUTER_LAB', capacity: 65, equipment: ['Workstations'], departmentId: 'al', isAvailable: true },
      ],
      courseAssignments: [
        { id: 'ca-iot', studentGroupId: 'cy-a', subjectId: 'iot', facultyId: 'f-yogesh', periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { id: 'ca-ns', studentGroupId: 'cy-a', subjectId: 'ns', facultyId: 'f-neha', periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { id: 'ca-nsl', studentGroupId: 'cy-a', subjectId: 'ns-l', facultyId: 'f-neha', periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { id: 'ca-nlp', studentGroupId: 'al-a', subjectId: 'nlp', facultyId: 'f-shweta', periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { id: 'ca-nlpl', studentGroupId: 'al-a', subjectId: 'nlp-l', facultyId: 'f-shweta', periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
      ],
    };

    const res = solveTimetable(sirtDomain, [], { scope: 'ENTIRE_COLLEGE' });
    expect(res.validation.isValid).toBe(true);
    expect(res.validation.hardConflictCount).toBe(0);
    // Ensure no session occupies period 5 (LUNCH 11:50–12:30) or crosses from P4 into P5
    const crossesLunch = res.sessions.some(
      (s) => s.startPeriod <= 5 && s.startPeriod + s.duration - 1 >= 5
    );
    expect(crossesLunch).toBe(false);
    expect(res.sessions.every((s) => s.dayOfWeek >= 1 && s.dayOfWeek <= 5)).toBe(true);
  });

  it('solves full 10-section SIRT Bhopal 3rd & 5th Sem college schedule with shared faculty and 0 hard conflicts', () => {
    const rooms = [
      ...Array.from({ length: 10 }, (_, i) => ({
        id: `cr-${i + 1}`,
        code: `CR-${String(i + 1).padStart(2, '0')}`,
        name: `Classroom CR-${String(i + 1).padStart(2, '0')}`,
        roomType: 'CLASSROOM' as const,
        capacity: 65,
        equipment: ['Projector'],
        departmentId: i < 4 || i === 6 || i === 7 ? 'al' : 'cy',
        isAvailable: true,
      })),
      ...Array.from({ length: 8 }, (_, i) => ({
        id: `lab-${i + 1}`,
        code: `Lab ${i + 1}`,
        name: `Lab ${i + 1}`,
        roomType: (i === 3 || i === 6 ? 'SPECIALIZED_LAB' : 'COMPUTER_LAB') as 'SPECIALIZED_LAB' | 'COMPUTER_LAB',
        capacity: 65,
        equipment: i === 3 || i === 6 ? ['Workstations', 'IoT Kits'] : ['Workstations'],
        departmentId: null,
        isAvailable: true,
      })),
    ];

    const groups = [
      { id: 'al3a', departmentId: 'al', departmentCode: 'AL', programId: 'p-al', semester: 3, section: 'A', name: 'AL-III(A)', studentCount: 60 },
      { id: 'al3b', departmentId: 'al', departmentCode: 'AL', programId: 'p-al', semester: 3, section: 'B', name: 'AL-III(B)', studentCount: 60 },
      { id: 'al3c', departmentId: 'al', departmentCode: 'AL', programId: 'p-al', semester: 3, section: 'C', name: 'AL-III(C)', studentCount: 60 },
      { id: 'al3d', departmentId: 'al', departmentCode: 'AL', programId: 'p-al', semester: 3, section: 'D', name: 'AL-III(D)', studentCount: 60 },
      { id: 'cy3a', departmentId: 'cy', departmentCode: 'CY', programId: 'p-cy', semester: 3, section: 'A', name: 'CY-III(A)', studentCount: 58 },
      { id: 'cy3b', departmentId: 'cy', departmentCode: 'CY', programId: 'p-cy', semester: 3, section: 'B', name: 'CY-III(B)', studentCount: 58 },
      { id: 'cy5a', departmentId: 'cy', departmentCode: 'CY', programId: 'p-cy', semester: 5, section: 'A', name: 'CY-V A', studentCount: 58 },
      { id: 'cy5b', departmentId: 'cy', departmentCode: 'CY', programId: 'p-cy', semester: 5, section: 'B', name: 'CY-V B', studentCount: 56 },
      { id: 'al5a', departmentId: 'al', departmentCode: 'AL', programId: 'p-al', semester: 5, section: 'A', name: 'AL-V A', studentCount: 60 },
      { id: 'al5b', departmentId: 'al', departmentCode: 'AL', programId: 'p-al', semester: 5, section: 'B', name: 'AL-V B', studentCount: 58 },
    ];

    const subjects = [
      { id: 'th1', departmentId: 'al', code: 'TH1', name: 'Core Theory 1', sessionType: 'THEORY' as const, weeklyHours: 4, preferredRoomType: 'CLASSROOM' as const, requiredEquipment: ['Projector'] },
      { id: 'th2', departmentId: 'al', code: 'TH2', name: 'Core Theory 2', sessionType: 'THEORY' as const, weeklyHours: 4, preferredRoomType: 'CLASSROOM' as const, requiredEquipment: ['Projector'] },
      { id: 'th3', departmentId: 'cy', code: 'TH3', name: 'Core Theory 3', sessionType: 'THEORY' as const, weeklyHours: 4, preferredRoomType: 'CLASSROOM' as const, requiredEquipment: [] },
      { id: 'th4', departmentId: 'cy', code: 'TH4', name: 'Core Theory 4', sessionType: 'THEORY' as const, weeklyHours: 4, preferredRoomType: 'CLASSROOM' as const, requiredEquipment: [] },
      { id: 'lab1', departmentId: 'al', code: 'LAB1', name: 'Practical Lab 1', sessionType: 'PRACTICAL' as const, weeklyHours: 2, preferredRoomType: 'COMPUTER_LAB' as const, requiredEquipment: ['Workstations'] },
      { id: 'lab2', departmentId: 'cy', code: 'LAB2', name: 'Practical Lab 2', sessionType: 'PRACTICAL' as const, weeklyHours: 2, preferredRoomType: 'COMPUTER_LAB' as const, requiredEquipment: ['Workstations'] },
      { id: 'lab3', departmentId: 'cy', code: 'LAB3', name: 'IoT Lab', sessionType: 'PRACTICAL' as const, weeklyHours: 2, preferredRoomType: 'SPECIALIZED_LAB' as const, requiredEquipment: ['Workstations', 'IoT Kits'] },
      { id: 'apt', departmentId: 'cy', code: 'APT', name: 'Aptitude', sessionType: 'THEORY' as const, weeklyHours: 1, preferredRoomType: 'CLASSROOM' as const, requiredEquipment: [] },
      { id: 'eoi', departmentId: 'al', code: 'EOI', name: 'EOI', sessionType: 'THEORY' as const, weeklyHours: 2, preferredRoomType: 'CLASSROOM' as const, requiredEquipment: [] },
    ];

    const facultyList = Array.from({ length: 30 }, (_, i) => ({
      id: `f-${i + 1}`,
      employeeCode: `SIRT-${101 + i}`,
      name: `Prof. Faculty ${i + 1}`,
      email: `f${i + 1}@sirtbhopal.edu`,
      departmentId: i % 2 === 0 ? 'al' : 'cy',
      maxWeeklyPeriods: 22,
      isActive: true,
      qualifiedSubjectIds: subjects.map((s) => s.id),
      availability: {},
    }));

    const courseAssignments = groups.flatMap((g, gi) => [
      { id: `ca-${g.id}-1`, studentGroupId: g.id, subjectId: 'th1', facultyId: `f-${(gi % 10) + 1}`, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM' as const, requiredEquipment: ['Projector'] },
      { id: `ca-${g.id}-2`, studentGroupId: g.id, subjectId: 'th2', facultyId: `f-${((gi + 3) % 10) + 11}`, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM' as const, requiredEquipment: ['Projector'] },
      { id: `ca-${g.id}-3`, studentGroupId: g.id, subjectId: 'th3', facultyId: `f-${((gi + 5) % 10) + 11}`, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM' as const, requiredEquipment: [] },
      { id: `ca-${g.id}-4`, studentGroupId: g.id, subjectId: 'th4', facultyId: `f-${(gi % 10) + 21}`, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM' as const, requiredEquipment: [] },
      { id: `ca-${g.id}-5`, studentGroupId: g.id, subjectId: 'lab1', facultyId: `f-${((gi + 2) % 10) + 1}`, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB' as const, requiredEquipment: ['Workstations'] },
      { id: `ca-${g.id}-6`, studentGroupId: g.id, subjectId: 'lab2', facultyId: `f-${((gi + 4) % 10) + 21}`, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB' as const, requiredEquipment: ['Workstations'] },
      { id: `ca-${g.id}-7`, studentGroupId: g.id, subjectId: 'apt', facultyId: `f-${(gi % 3) + 1}`, periodsPerWeek: 1, sessionPattern: [1], preferredRoomType: 'CLASSROOM' as const, requiredEquipment: [] },
      { id: `ca-${g.id}-8`, studentGroupId: g.id, subjectId: 'eoi', facultyId: `f-${(gi % 10) + 21}`, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'CLASSROOM' as const, requiredEquipment: [] },
    ]);

    const fullDomain: SchedulingDomain = {
      termId: 'term-3-5',
      workingDays: [1, 2, 3, 4, 5],
      timeSlots: [
        { periodNumber: 1, label: 'Period I', startTime: '08:30', endTime: '09:20', isBreak: false, isAfternoon: false },
        { periodNumber: 2, label: 'Period II', startTime: '09:20', endTime: '10:10', isBreak: false, isAfternoon: false },
        { periodNumber: 3, label: 'Period III', startTime: '10:10', endTime: '11:00', isBreak: false, isAfternoon: false },
        { periodNumber: 4, label: 'Period IV', startTime: '11:00', endTime: '11:50', isBreak: false, isAfternoon: false },
        { periodNumber: 5, label: 'LUNCH', startTime: '11:50', endTime: '12:30', isBreak: true, isAfternoon: false },
        { periodNumber: 6, label: 'Period V', startTime: '12:30', endTime: '01:20', isBreak: false, isAfternoon: true },
        { periodNumber: 7, label: 'Period VI', startTime: '01:20', endTime: '02:10', isBreak: false, isAfternoon: true },
        { periodNumber: 8, label: 'Period VII', startTime: '02:10', endTime: '03:00', isBreak: false, isAfternoon: true },
      ],
      studentGroups: groups,
      subjects,
      faculty: facultyList,
      rooms,
      courseAssignments,
    };

    const res = solveTimetable(fullDomain, [], { scope: 'ENTIRE_COLLEGE', timeoutMs: 6500 });
    expect(res.validation.isValid).toBe(true);
    expect(res.validation.hardConflictCount).toBe(0);
    expect(res.diagnostics.placedTasks).toBe(res.diagnostics.totalTasks);
    expect(new Set(res.sessions.map((s) => s.studentGroupId)).size).toBe(10);
  });
});
