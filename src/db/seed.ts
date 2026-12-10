import { count } from 'drizzle-orm';
import { db } from './index.ts';
import {
  academicPrograms,
  academicTerms,
  aiScheduleRequests,
  auditLogs,
  calendarExceptions,
  courseAssignments,
  departments,
  faculty,
  facultyAvailability,
  facultySubjects,
  generationJobs,
  importJobs,
  rooms,
  schedulingRules,
  studentGroups,
  subjects,
  timeSlots,
  timetableVersions,
  timetableSessions,
} from './schema.ts';
import { loadSchedulingDomainFromDb } from '../optimizer/dataLoader.ts';
import { solveTimetable } from '../optimizer/solver.ts';

let seedPromise: Promise<void> | null = null;

export async function resetAndReseedCollege(): Promise<void> {
  await db.delete(aiScheduleRequests);
  await db.delete(timetableVersions);
  await db.delete(generationJobs);
  await db.delete(courseAssignments);
  await db.delete(calendarExceptions);
  await db.delete(schedulingRules);
  await db.delete(facultyAvailability);
  await db.delete(facultySubjects);
  await db.delete(faculty);
  await db.delete(subjects);
  await db.delete(studentGroups);
  await db.delete(academicPrograms);
  await db.delete(departments);
  await db.delete(rooms);
  await db.delete(timeSlots);
  await db.delete(academicTerms);
  await db.delete(importJobs);
  await db.delete(auditLogs);
  seedPromise = null;
  await ensureCollegeSeeded();
}

export async function ensureCollegeSeeded(): Promise<void> {
  if (seedPromise) {
    return seedPromise;
  }

  seedPromise = (async () => {
    try {
      const [{ value: deptCount }] = await db.select({ value: count() }).from(departments);
      if (Number(deptCount) > 0) {
        return;
      }

      // 1. Academic Term (SIRT Bhopal — 3rd & 5th Semesters, w.e.f 16/11/2026)
      const [term] = await db
        .insert(academicTerms)
        .values({
          name: 'SIRT Bhopal · 3rd & 5th Sem (w.e.f 16/11/2026)',
          academicYear: '2026-2027',
          startDate: '2026-11-16',
          endDate: '2027-04-30',
          workingDays: [1, 2, 3, 4, 5],
          isActive: true,
        })
        .returning();

      // 2. Departments (AIML & Cyber Security)
      const [cyb, aiml] = await db
        .insert(departments)
        .values([
          {
            code: 'CY',
            name: 'Cyber Security (SIRT Bhopal)',
            headName: 'Dr. M. Fatima',
          },
          {
            code: 'AL',
            name: 'Artificial Intelligence & Machine Learning (SIRT Bhopal)',
            headName: 'Dr. Shweta Singh',
          },
        ])
        .returning();

      // 3. Programs
      const [progCyb, progAiml] = await db
        .insert(academicPrograms)
        .values([
          {
            departmentId: cyb.id,
            code: 'BTECH-CY',
            name: 'B.Tech Cyber Security',
            degreeLevel: 'Undergraduate',
            durationSemesters: 8,
          },
          {
            departmentId: aiml.id,
            code: 'BTECH-AL',
            name: 'B.Tech AIML',
            degreeLevel: 'Undergraduate',
            durationSemesters: 8,
          },
        ])
        .returning();

      // 4. Student Groups — ONLY 3rd Semester & 5th Semester (10 sections total)
      const [al3A, al3B, al3C, al3D, cy3A, cy3B, cy5A, cy5B, al5A, al5B] = await db
        .insert(studentGroups)
        .values([
          // 3rd Semester Sections (CR-01 to CR-06)
          { departmentId: aiml.id, programId: progAiml.id, termId: term.id, semester: 3, section: 'A', name: 'AL-III(A)', studentCount: 60 },
          { departmentId: aiml.id, programId: progAiml.id, termId: term.id, semester: 3, section: 'B', name: 'AL-III(B)', studentCount: 60 },
          { departmentId: aiml.id, programId: progAiml.id, termId: term.id, semester: 3, section: 'C', name: 'AL-III(C)', studentCount: 60 },
          { departmentId: aiml.id, programId: progAiml.id, termId: term.id, semester: 3, section: 'D', name: 'AL-III(D)', studentCount: 60 },
          { departmentId: cyb.id, programId: progCyb.id, termId: term.id, semester: 3, section: 'A', name: 'CY-III(A)', studentCount: 58 },
          { departmentId: cyb.id, programId: progCyb.id, termId: term.id, semester: 3, section: 'B', name: 'CY-III(B)', studentCount: 58 },
          // 5th Semester Sections (CR-07 to CR-10)
          { departmentId: cyb.id, programId: progCyb.id, termId: term.id, semester: 5, section: 'A', name: 'CY-V A', studentCount: 58 },
          { departmentId: cyb.id, programId: progCyb.id, termId: term.id, semester: 5, section: 'B', name: 'CY-V B', studentCount: 56 },
          { departmentId: aiml.id, programId: progAiml.id, termId: term.id, semester: 5, section: 'A', name: 'AL-V A', studentCount: 60 },
          { departmentId: aiml.id, programId: progAiml.id, termId: term.id, semester: 5, section: 'B', name: 'AL-V B', studentCount: 58 },
        ])
        .returning();

      // 5. Exact SIRT Bhopal Time Slots (08:30–03:00 with 11:50–12:30 LUNCH)
      await db.insert(timeSlots).values([
        { periodNumber: 1, label: 'Period I', startTime: '08:30', endTime: '09:20', isBreak: false, isAfternoon: false, sortOrder: 1 },
        { periodNumber: 2, label: 'Period II', startTime: '09:20', endTime: '10:10', isBreak: false, isAfternoon: false, sortOrder: 2 },
        { periodNumber: 3, label: 'Period III', startTime: '10:10', endTime: '11:00', isBreak: false, isAfternoon: false, sortOrder: 3 },
        { periodNumber: 4, label: 'Period IV', startTime: '11:00', endTime: '11:50', isBreak: false, isAfternoon: false, sortOrder: 4 },
        { periodNumber: 5, label: 'LUNCH', startTime: '11:50', endTime: '12:30', isBreak: true, isAfternoon: false, sortOrder: 5 },
        { periodNumber: 6, label: 'Period V', startTime: '12:30', endTime: '01:20', isBreak: false, isAfternoon: true, sortOrder: 6 },
        { periodNumber: 7, label: 'Period VI', startTime: '01:20', endTime: '02:10', isBreak: false, isAfternoon: true, sortOrder: 7 },
        { periodNumber: 8, label: 'Period VII', startTime: '02:10', endTime: '03:00', isBreak: false, isAfternoon: true, sortOrder: 8 },
      ]);

      // 6. Classrooms CR-01..CR-10 & Labs 1..8
      await db.insert(rooms).values([
        { code: 'CR-01', name: 'Classroom CR-01 (AL-III A)', building: 'AIML & Cyber Block', roomType: 'CLASSROOM', capacity: 65, equipment: ['Projector', 'Smart Board'], departmentId: aiml.id, isAvailable: true },
        { code: 'CR-02', name: 'Classroom CR-02 (AL-III B)', building: 'AIML & Cyber Block', roomType: 'CLASSROOM', capacity: 65, equipment: ['Projector', 'Whiteboard'], departmentId: aiml.id, isAvailable: true },
        { code: 'CR-03', name: 'Classroom CR-03 (AL-III C)', building: 'AIML & Cyber Block', roomType: 'CLASSROOM', capacity: 65, equipment: ['Projector', 'Whiteboard'], departmentId: aiml.id, isAvailable: true },
        { code: 'CR-04', name: 'Classroom CR-04 (AL-III D)', building: 'AIML & Cyber Block', roomType: 'CLASSROOM', capacity: 65, equipment: ['Projector', 'Whiteboard'], departmentId: aiml.id, isAvailable: true },
        { code: 'CR-05', name: 'Classroom CR-05 (CY-III A)', building: 'AIML & Cyber Block', roomType: 'CLASSROOM', capacity: 65, equipment: ['Projector', 'Smart Board'], departmentId: cyb.id, isAvailable: true },
        { code: 'CR-06', name: 'Classroom CR-06 (CY-III B)', building: 'AIML & Cyber Block', roomType: 'CLASSROOM', capacity: 65, equipment: ['Projector', 'Whiteboard'], departmentId: cyb.id, isAvailable: true },
        { code: 'CR-07', name: 'Classroom CR-07 (AL-V A)', building: 'AIML & Cyber Block', roomType: 'CLASSROOM', capacity: 65, equipment: ['Projector', 'Smart Board'], departmentId: aiml.id, isAvailable: true },
        { code: 'CR-08', name: 'Classroom CR-08 (AL-V B)', building: 'AIML & Cyber Block', roomType: 'CLASSROOM', capacity: 65, equipment: ['Projector', 'Whiteboard'], departmentId: aiml.id, isAvailable: true },
        { code: 'CR-09', name: 'Classroom CR-09 (CY-V A)', building: 'AIML & Cyber Block', roomType: 'CLASSROOM', capacity: 65, equipment: ['Projector', 'Smart Board'], departmentId: cyb.id, isAvailable: true },
        { code: 'CR-10', name: 'Classroom CR-10 (CY-V B)', building: 'AIML & Cyber Block', roomType: 'CLASSROOM', capacity: 65, equipment: ['Projector', 'Whiteboard'], departmentId: cyb.id, isAvailable: true },
        { code: 'Lab 1', name: 'Computer Lab 1', building: 'Computing Lab Wing', roomType: 'COMPUTER_LAB', capacity: 65, equipment: ['Workstations', 'Linux/IDE'], departmentId: cyb.id, isAvailable: true },
        { code: 'Lab 2', name: 'Computer Lab 2', building: 'Computing Lab Wing', roomType: 'COMPUTER_LAB', capacity: 65, equipment: ['Workstations', 'Linux/IDE'], departmentId: aiml.id, isAvailable: true },
        { code: 'Lab 3', name: 'Systems & OS Lab 3', building: 'Computing Lab Wing', roomType: 'COMPUTER_LAB', capacity: 65, equipment: ['Workstations', 'Linux/IDE'], departmentId: aiml.id, isAvailable: true },
        { code: 'Lab 4', name: 'IoT & Deep Learning Lab 4', building: 'Computing Lab Wing', roomType: 'SPECIALIZED_LAB', capacity: 65, equipment: ['Workstations', 'IoT Kits', 'GPU Nodes'], departmentId: null, isAvailable: true },
        { code: 'Lab 5', name: 'Security & Python Lab 5', building: 'Computing Lab Wing', roomType: 'COMPUTER_LAB', capacity: 65, equipment: ['Workstations', 'Sandbox'], departmentId: null, isAvailable: true },
        { code: 'Lab 6', name: 'Algorithms & DBMS Lab 6', building: 'Computing Lab Wing', roomType: 'COMPUTER_LAB', capacity: 65, equipment: ['Workstations', 'SQL/IDE'], departmentId: null, isAvailable: true },
        { code: 'Lab 7', name: 'IoT & OOPM Lab 7', building: 'Computing Lab Wing', roomType: 'SPECIALIZED_LAB', capacity: 65, equipment: ['Workstations', 'IoT Kits'], departmentId: cyb.id, isAvailable: true },
        { code: 'Lab 8', name: 'AI & Python Lab 8', building: 'Computing Lab Wing', roomType: 'COMPUTER_LAB', capacity: 65, equipment: ['Workstations', 'GPU Nodes'], departmentId: aiml.id, isAvailable: true },
      ]);

      // 7. Subjects across 3rd & 5th Semesters
      const [
        // 5th Sem subjects
        subDaa,
        subIot,
        subNs,
        subOs,
        subDbms,
        subNlp,
        subDl,
        subDaaLab,
        subIotLab,
        subNsLab,
        subOsLab,
        subDbmsLab,
        subNlpLab,
        subDlLab,
        subTech,
        subMp,
        // 3rd Sem subjects
        subAi,
        subDs,
        subTc,
        subOopm,
        subIps,
        subDigs,
        subFocs,
        subAiLab,
        subDsLab,
        subOopmLab,
        subPyLab,
        subDigsLab,
        // Shared training & mentoring
        subApt,
        subSs,
        subEoi,
      ] = await db
        .insert(subjects)
        .values([
          // 5th Sem
          { departmentId: cyb.id, code: 'DAA', name: 'Design & Analysis of Algorithms', sessionType: 'THEORY', weeklyHours: 4, preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
          { departmentId: cyb.id, code: 'IOT', name: 'Internet of Things', sessionType: 'THEORY', weeklyHours: 4, preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
          { departmentId: cyb.id, code: 'NS', name: 'Network Security', sessionType: 'THEORY', weeklyHours: 4, preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
          { departmentId: cyb.id, code: 'OS', name: 'Operating Systems', sessionType: 'THEORY', weeklyHours: 4, preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
          { departmentId: aiml.id, code: 'DBMS', name: 'Database Management Systems', sessionType: 'THEORY', weeklyHours: 4, preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
          { departmentId: aiml.id, code: 'NLP', name: 'Natural Language Processing', sessionType: 'THEORY', weeklyHours: 4, preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
          { departmentId: aiml.id, code: 'DL', name: 'Deep Learning', sessionType: 'THEORY', weeklyHours: 4, preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
          { departmentId: cyb.id, code: 'DAA-L', name: 'DAA Practical Lab', sessionType: 'PRACTICAL', weeklyHours: 2, preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
          { departmentId: cyb.id, code: 'IOT-L', name: 'IoT Practical Lab', sessionType: 'PRACTICAL', weeklyHours: 2, preferredRoomType: 'SPECIALIZED_LAB', requiredEquipment: ['Workstations', 'IoT Kits'] },
          { departmentId: cyb.id, code: 'NS-L', name: 'Network Security Lab', sessionType: 'PRACTICAL', weeklyHours: 2, preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
          { departmentId: aiml.id, code: 'OS-L', name: 'Operating Systems Lab', sessionType: 'PRACTICAL', weeklyHours: 2, preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
          { departmentId: aiml.id, code: 'DBMS-L', name: 'DBMS Practical Lab', sessionType: 'PRACTICAL', weeklyHours: 2, preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
          { departmentId: aiml.id, code: 'NLP-L', name: 'NLP Practical Lab', sessionType: 'PRACTICAL', weeklyHours: 2, preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
          { departmentId: aiml.id, code: 'DL-L', name: 'Deep Learning Lab', sessionType: 'PRACTICAL', weeklyHours: 2, preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
          { departmentId: cyb.id, code: 'TECH', name: 'Technical Training', sessionType: 'THEORY', weeklyHours: 2, preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
          { departmentId: cyb.id, code: 'MP', name: 'Minor Project Lab', sessionType: 'PRACTICAL', weeklyHours: 2, preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },

          // 3rd Sem
          { departmentId: aiml.id, code: 'AI', name: 'Artificial Intelligence', sessionType: 'THEORY', weeklyHours: 4, preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
          { departmentId: aiml.id, code: 'DS', name: 'Data Structures', sessionType: 'THEORY', weeklyHours: 4, preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
          { departmentId: aiml.id, code: 'TC', name: 'Technical Communication', sessionType: 'THEORY', weeklyHours: 4, preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
          { departmentId: aiml.id, code: 'OOPM', name: 'Object Oriented Programming & Methodology', sessionType: 'THEORY', weeklyHours: 4, preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
          { departmentId: aiml.id, code: 'IPS', name: 'Probability & Statistics (IPS)', sessionType: 'THEORY', weeklyHours: 4, preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
          { departmentId: cyb.id, code: 'DIGS', name: 'Digital Systems', sessionType: 'THEORY', weeklyHours: 4, preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
          { departmentId: cyb.id, code: 'FOCS', name: 'Foundations of Cyber Security', sessionType: 'THEORY', weeklyHours: 4, preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
          { departmentId: aiml.id, code: 'AI-L', name: 'Artificial Intelligence Lab', sessionType: 'PRACTICAL', weeklyHours: 2, preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
          { departmentId: aiml.id, code: 'DS-L', name: 'Data Structures Lab', sessionType: 'PRACTICAL', weeklyHours: 2, preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
          { departmentId: aiml.id, code: 'OOPM-L', name: 'OOPM Practical Lab', sessionType: 'PRACTICAL', weeklyHours: 2, preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
          { departmentId: aiml.id, code: 'PY-L', name: 'Python Programming Lab', sessionType: 'PRACTICAL', weeklyHours: 2, preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
          { departmentId: cyb.id, code: 'DIGS-L', name: 'Digital Systems Lab', sessionType: 'PRACTICAL', weeklyHours: 2, preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },

          // Shared Training & Mentoring
          { departmentId: cyb.id, code: 'APT', name: 'Aptitude Training', sessionType: 'THEORY', weeklyHours: 1, preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
          { departmentId: aiml.id, code: 'SS', name: 'Soft Skills', sessionType: 'THEORY', weeklyHours: 1, preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
          { departmentId: cyb.id, code: 'EOI', name: 'EOI / TG / Mentoring', sessionType: 'THEORY', weeklyHours: 2, preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        ])
        .returning();

      // 8. Complete Faculty Roster from both 3rd Sem & 5th Sem SIRT Bhopal Timetables
      const [
        facYogesh,
        facNeha,
        facFatima,
        facNidhi,
        facSukhsagar,
        facMohnish,
        facShweta,
        facMeenali,
        facKalpana,
        facMadhav,
        facRachit,
        facNeeraj,
        facRammanohar,
        facDigent,
        facDivya,
        facAvinashKaur,
        facVinita,
        facSowjanya,
        facApurve,
        facRuchi,
        facMonikaRokde,
        facVishalKumar,
        // 3rd Sem additional teachers
        facRithiga,
        facSarika,
        facGurusharan,
        facCharu,
        facGarima,
        facAditya,
        facSuhavana,
        facUmesh,
        facRavikesh,
        facSutiRaj,
        facDhamande,
        facAmarNayak,
        facPrachi,
        facLeesa,
        facRachna,
        facVishalSharma,
        facAvinashPandey,
        facMonikaRajput,
      ] = await db
        .insert(faculty)
        .values([
          { employeeCode: 'SIRT-101', name: 'Prof. Yogesh Sahu', email: 'yogesh.sahu@sirtbhopal.edu', departmentId: cyb.id, designation: 'Assistant Professor', maxWeeklyPeriods: 20, isActive: true },
          { employeeCode: 'SIRT-102', name: 'Prof. Neha Sharma', email: 'neha.sharma@sirtbhopal.edu', departmentId: cyb.id, designation: 'Assistant Professor', maxWeeklyPeriods: 22, isActive: true },
          { employeeCode: 'SIRT-103', name: 'Dr. M. Fatima', email: 'm.fatima@sirtbhopal.edu', departmentId: cyb.id, designation: 'Professor & HoD', maxWeeklyPeriods: 18, isActive: true },
          { employeeCode: 'SIRT-104', name: 'Dr. Nidhi Singh', email: 'nidhi.singh@sirtbhopal.edu', departmentId: cyb.id, designation: 'Associate Professor', maxWeeklyPeriods: 22, isActive: true },
          { employeeCode: 'SIRT-105', name: 'Prof. Sukhsagar Vishwakarma', email: 'sukhsagar.v@sirtbhopal.edu', departmentId: cyb.id, designation: 'Assistant Professor', maxWeeklyPeriods: 16, isActive: true },
          { employeeCode: 'SIRT-106', name: 'Prof. Mohnish Patel', email: 'mohnish.patel@sirtbhopal.edu', departmentId: aiml.id, designation: 'Assistant Professor', maxWeeklyPeriods: 22, isActive: true },
          { employeeCode: 'SIRT-107', name: 'Dr. Shweta Singh', email: 'shweta.singh@sirtbhopal.edu', departmentId: aiml.id, designation: 'Professor & HoD', maxWeeklyPeriods: 22, isActive: true },
          { employeeCode: 'SIRT-108', name: 'Prof. Meenali Paul', email: 'meenali.paul@sirtbhopal.edu', departmentId: aiml.id, designation: 'Assistant Professor', maxWeeklyPeriods: 22, isActive: true },
          { employeeCode: 'SIRT-109', name: 'Dr. Kalpana Rai', email: 'kalpana.rai@sirtbhopal.edu', departmentId: aiml.id, designation: 'Associate Professor', maxWeeklyPeriods: 16, isActive: true },
          { employeeCode: 'SIRT-110', name: 'Prof. Madhav Sahu', email: 'madhav.sahu@sirtbhopal.edu', departmentId: aiml.id, designation: 'Assistant Professor', maxWeeklyPeriods: 18, isActive: true },
          { employeeCode: 'SIRT-111', name: 'Prof. Rachit Jaish', email: 'rachit.jaish@sirtbhopal.edu', departmentId: cyb.id, designation: 'Technical Trainer', maxWeeklyPeriods: 16, isActive: true },
          { employeeCode: 'SIRT-112', name: 'Prof. Neeraj Katiyar', email: 'neeraj.katiyar@sirtbhopal.edu', departmentId: cyb.id, designation: 'Aptitude Trainer', maxWeeklyPeriods: 14, isActive: true },
          { employeeCode: 'SIRT-113', name: 'Prof. Rammanohar Kushwaha', email: 'rammanohar.k@sirtbhopal.edu', departmentId: aiml.id, designation: 'Aptitude Trainer', maxWeeklyPeriods: 14, isActive: true },
          { employeeCode: 'SIRT-114', name: 'Prof. Digent Arora', email: 'digent.arora@sirtbhopal.edu', departmentId: aiml.id, designation: 'Aptitude Trainer', maxWeeklyPeriods: 14, isActive: true },
          { employeeCode: 'SIRT-115', name: 'Prof. Divya Prakash', email: 'divya.prakash@sirtbhopal.edu', departmentId: cyb.id, designation: 'Soft Skills Trainer', maxWeeklyPeriods: 14, isActive: true },
          { employeeCode: 'SIRT-116', name: 'Prof. Avinash Kaur', email: 'avinash.kaur@sirtbhopal.edu', departmentId: aiml.id, designation: 'Soft Skills Trainer', maxWeeklyPeriods: 14, isActive: true },
          { employeeCode: 'SIRT-117', name: 'Prof. Vinita Jain', email: 'vinita.jain@sirtbhopal.edu', departmentId: cyb.id, designation: 'Assistant Professor', maxWeeklyPeriods: 20, isActive: true },
          { employeeCode: 'SIRT-118', name: 'Prof. G. Sowjanya', email: 'g.sowjanya@sirtbhopal.edu', departmentId: aiml.id, designation: 'Assistant Professor', maxWeeklyPeriods: 20, isActive: true },
          { employeeCode: 'SIRT-119', name: 'Prof. Apurve Roy', email: 'apurve.roy@sirtbhopal.edu', departmentId: aiml.id, designation: 'Assistant Professor', maxWeeklyPeriods: 20, isActive: true },
          { employeeCode: 'SIRT-120', name: 'Prof. Ruchi Gupta', email: 'ruchi.gupta@sirtbhopal.edu', departmentId: cyb.id, designation: 'Assistant Professor', maxWeeklyPeriods: 20, isActive: true },
          { employeeCode: 'SIRT-121', name: 'Prof. Monika Rokde', email: 'monika.rokde@sirtbhopal.edu', departmentId: aiml.id, designation: 'Assistant Professor', maxWeeklyPeriods: 16, isActive: true },
          { employeeCode: 'SIRT-122', name: 'Mr. Vishal Kumar', email: 'vishal.kumar@sirtbhopal.edu', departmentId: aiml.id, designation: 'Faculty Mentor & Lab', maxWeeklyPeriods: 16, isActive: true },
          { employeeCode: 'SIRT-123', name: 'Prof. Rithiga', email: 'rithiga@sirtbhopal.edu', departmentId: aiml.id, designation: 'Assistant Professor', maxWeeklyPeriods: 16, isActive: true },
          { employeeCode: 'SIRT-124', name: 'Prof. Sarika Saxena', email: 'sarika.saxena@sirtbhopal.edu', departmentId: aiml.id, designation: 'Assistant Professor', maxWeeklyPeriods: 16, isActive: true },
          { employeeCode: 'SIRT-125', name: 'Prof. Gurusharan Kaur', email: 'gurusharan.k@sirtbhopal.edu', departmentId: aiml.id, designation: 'Assistant Professor', maxWeeklyPeriods: 16, isActive: true },
          { employeeCode: 'SIRT-126', name: 'Prof. Charu Khatri', email: 'charu.khatri@sirtbhopal.edu', departmentId: aiml.id, designation: 'Assistant Professor', maxWeeklyPeriods: 16, isActive: true },
          { employeeCode: 'SIRT-127', name: 'Prof. Garima D', email: 'garima.d@sirtbhopal.edu', departmentId: aiml.id, designation: 'Assistant Professor', maxWeeklyPeriods: 18, isActive: true },
          { employeeCode: 'SIRT-128', name: 'Prof. Aditya Sharma', email: 'aditya.sharma@sirtbhopal.edu', departmentId: aiml.id, designation: 'Assistant Professor', maxWeeklyPeriods: 14, isActive: true },
          { employeeCode: 'SIRT-129', name: 'Prof. Suhavana Dubey', email: 'suhavana.dubey@sirtbhopal.edu', departmentId: aiml.id, designation: 'Assistant Professor', maxWeeklyPeriods: 16, isActive: true },
          { employeeCode: 'SIRT-130', name: 'Prof. Umesh Gera', email: 'umesh.gera@sirtbhopal.edu', departmentId: aiml.id, designation: 'Assistant Professor', maxWeeklyPeriods: 18, isActive: true },
          { employeeCode: 'SIRT-131', name: 'Prof. Ravikesh Kumar', email: 'ravikesh.kumar@sirtbhopal.edu', departmentId: aiml.id, designation: 'Assistant Professor', maxWeeklyPeriods: 14, isActive: true },
          { employeeCode: 'SIRT-132', name: 'Prof. Suti Raj', email: 'suti.raj@sirtbhopal.edu', departmentId: aiml.id, designation: 'Assistant Professor', maxWeeklyPeriods: 14, isActive: true },
          { employeeCode: 'SIRT-133', name: 'Dr. Chandrashekhar Dhamande', email: 'c.dhamande@sirtbhopal.edu', departmentId: aiml.id, designation: 'Associate Professor', maxWeeklyPeriods: 16, isActive: true },
          { employeeCode: 'SIRT-134', name: 'Prof. Amar Nayak', email: 'amar.nayak@sirtbhopal.edu', departmentId: aiml.id, designation: 'Assistant Professor', maxWeeklyPeriods: 16, isActive: true },
          { employeeCode: 'SIRT-135', name: 'Prof. Prachi Wadhawa', email: 'prachi.wadhawa@sirtbhopal.edu', departmentId: cyb.id, designation: 'Assistant Professor', maxWeeklyPeriods: 18, isActive: true },
          { employeeCode: 'SIRT-136', name: 'Prof. Leesa Santosh', email: 'leesa.santosh@sirtbhopal.edu', departmentId: cyb.id, designation: 'Assistant Professor', maxWeeklyPeriods: 16, isActive: true },
          { employeeCode: 'SIRT-137', name: 'Prof. Rachna Prasad', email: 'rachna.prasad@sirtbhopal.edu', departmentId: cyb.id, designation: 'Assistant Professor', maxWeeklyPeriods: 16, isActive: true },
          { employeeCode: 'SIRT-138', name: 'Prof. Vishal Sharma', email: 'vishal.sharma@sirtbhopal.edu', departmentId: aiml.id, designation: 'Assistant Professor', maxWeeklyPeriods: 14, isActive: true },
          { employeeCode: 'SIRT-139', name: 'Prof. Avinash Pandey', email: 'avinash.pandey@sirtbhopal.edu', departmentId: aiml.id, designation: 'Soft Skills Trainer', maxWeeklyPeriods: 14, isActive: true },
          { employeeCode: 'SIRT-140', name: 'Prof. Monika Rajput', email: 'monika.rajput@sirtbhopal.edu', departmentId: cyb.id, designation: 'Soft Skills Trainer', maxWeeklyPeriods: 14, isActive: true },
        ])
        .returning();

      // 9. Faculty Qualified Subjects
      await db.insert(facultySubjects).values([
        { facultyId: facYogesh.id, subjectId: subIot.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facYogesh.id, subjectId: subIotLab.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facYogesh.id, subjectId: subMp.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facYogesh.id, subjectId: subEoi.id, proficiencyLevel: 'SECONDARY' },
        { facultyId: facNeha.id, subjectId: subNs.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facNeha.id, subjectId: subNsLab.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facNeha.id, subjectId: subMp.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facNeha.id, subjectId: subAiLab.id, proficiencyLevel: 'SECONDARY' },
        { facultyId: facFatima.id, subjectId: subOs.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facFatima.id, subjectId: subOsLab.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facNidhi.id, subjectId: subDaa.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facNidhi.id, subjectId: subDs.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facNidhi.id, subjectId: subDsLab.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facNidhi.id, subjectId: subEoi.id, proficiencyLevel: 'SECONDARY' },
        { facultyId: facSukhsagar.id, subjectId: subDaaLab.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facSukhsagar.id, subjectId: subEoi.id, proficiencyLevel: 'SECONDARY' },
        { facultyId: facMohnish.id, subjectId: subDbms.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facMohnish.id, subjectId: subDbmsLab.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facMohnish.id, subjectId: subDaa.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facShweta.id, subjectId: subNlp.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facShweta.id, subjectId: subNlpLab.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facShweta.id, subjectId: subAiLab.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facShweta.id, subjectId: subEoi.id, proficiencyLevel: 'SECONDARY' },
        { facultyId: facMeenali.id, subjectId: subDl.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facMeenali.id, subjectId: subDlLab.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facMeenali.id, subjectId: subAiLab.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facMeenali.id, subjectId: subEoi.id, proficiencyLevel: 'SECONDARY' },
        { facultyId: facKalpana.id, subjectId: subOs.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facMadhav.id, subjectId: subOs.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facMadhav.id, subjectId: subOsLab.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facMadhav.id, subjectId: subAi.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facRachit.id, subjectId: subTech.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facNeeraj.id, subjectId: subApt.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facRammanohar.id, subjectId: subApt.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facDigent.id, subjectId: subApt.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facDivya.id, subjectId: subSs.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facAvinashKaur.id, subjectId: subSs.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facAvinashPandey.id, subjectId: subSs.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facMonikaRajput.id, subjectId: subSs.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facVinita.id, subjectId: subMp.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facVinita.id, subjectId: subOopm.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facVinita.id, subjectId: subOopmLab.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facSowjanya.id, subjectId: subAi.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facSowjanya.id, subjectId: subOopm.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facSowjanya.id, subjectId: subEoi.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facApurve.id, subjectId: subMp.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facApurve.id, subjectId: subOopm.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facRuchi.id, subjectId: subFocs.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facRuchi.id, subjectId: subPyLab.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facRuchi.id, subjectId: subEoi.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facMonikaRokde.id, subjectId: subOopmLab.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facMonikaRokde.id, subjectId: subEoi.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facVishalKumar.id, subjectId: subPyLab.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facRithiga.id, subjectId: subTc.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facSarika.id, subjectId: subDs.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facGurusharan.id, subjectId: subIps.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facCharu.id, subjectId: subTc.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facGarima.id, subjectId: subIps.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facAditya.id, subjectId: subDsLab.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facSuhavana.id, subjectId: subTc.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facUmesh.id, subjectId: subDs.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facUmesh.id, subjectId: subDsLab.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facRavikesh.id, subjectId: subPyLab.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facSutiRaj.id, subjectId: subEoi.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facDhamande.id, subjectId: subTc.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facAmarNayak.id, subjectId: subAi.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facPrachi.id, subjectId: subDigs.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facPrachi.id, subjectId: subDigsLab.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facLeesa.id, subjectId: subTc.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facRachna.id, subjectId: subTc.id, proficiencyLevel: 'PRIMARY' },
        { facultyId: facVishalSharma.id, subjectId: subOopmLab.id, proficiencyLevel: 'PRIMARY' },
      ]);

      // 10. Faculty Availability Grids (Mon–Fri, Periods I–VII skipping Lunch P5)
      const allFacultyIds = [
        facYogesh.id, facNeha.id, facFatima.id, facNidhi.id, facSukhsagar.id,
        facMohnish.id, facShweta.id, facMeenali.id, facKalpana.id, facMadhav.id,
        facRachit.id, facNeeraj.id, facRammanohar.id, facDigent.id, facDivya.id,
        facAvinashKaur.id, facVinita.id, facSowjanya.id, facApurve.id, facRuchi.id,
        facMonikaRokde.id, facVishalKumar.id, facRithiga.id, facSarika.id, facGurusharan.id,
        facCharu.id, facGarima.id, facAditya.id, facSuhavana.id, facUmesh.id,
        facRavikesh.id, facSutiRaj.id, facDhamande.id, facAmarNayak.id, facPrachi.id,
        facLeesa.id, facRachna.id, facVishalSharma.id, facAvinashPandey.id, facMonikaRajput.id,
      ];
      const availRows: Array<{
        facultyId: string;
        dayOfWeek: number;
        periodNumber: number;
        status: string;
      }> = [];
      for (const fId of allFacultyIds) {
        for (let d = 1; d <= 5; d++) {
          for (const p of [1, 2, 3, 4, 6, 7, 8]) {
            availRows.push({
              facultyId: fId,
              dayOfWeek: d,
              periodNumber: p,
              status: p <= 2 ? 'PREFERRED' : 'AVAILABLE',
            });
          }
        }
      }
      await db.insert(facultyAvailability).values(availRows);

      // 11. Course Assignments across 3rd Sem (6 sections) & 5th Sem (4 sections)
      await db.insert(courseAssignments).values([
        // ================= 3RD SEMESTER =================
        // AL-III(A)
        { termId: term.id, studentGroupId: al3A.id, subjectId: subAi.id, facultyId: facSowjanya.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: al3A.id, subjectId: subDs.id, facultyId: facSarika.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: al3A.id, subjectId: subTc.id, facultyId: facRithiga.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: al3A.id, subjectId: subOopm.id, facultyId: facApurve.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: al3A.id, subjectId: subIps.id, facultyId: facGurusharan.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: al3A.id, subjectId: subAiLab.id, facultyId: facMeenali.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: al3A.id, subjectId: subOopmLab.id, facultyId: facVishalSharma.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: al3A.id, subjectId: subPyLab.id, facultyId: facRuchi.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: al3A.id, subjectId: subSs.id, facultyId: facAvinashPandey.id, periodsPerWeek: 1, sessionPattern: [1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: al3A.id, subjectId: subApt.id, facultyId: facNeeraj.id, periodsPerWeek: 1, sessionPattern: [1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: al3A.id, subjectId: subEoi.id, facultyId: facShweta.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },

        // AL-III(B)
        { termId: term.id, studentGroupId: al3B.id, subjectId: subTc.id, facultyId: facCharu.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: al3B.id, subjectId: subAi.id, facultyId: facSowjanya.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: al3B.id, subjectId: subDs.id, facultyId: facSarika.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: al3B.id, subjectId: subOopm.id, facultyId: facApurve.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: al3B.id, subjectId: subIps.id, facultyId: facGarima.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: al3B.id, subjectId: subDsLab.id, facultyId: facAditya.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: al3B.id, subjectId: subOopmLab.id, facultyId: facVishalSharma.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: al3B.id, subjectId: subPyLab.id, facultyId: facRuchi.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: al3B.id, subjectId: subSs.id, facultyId: facDivya.id, periodsPerWeek: 1, sessionPattern: [1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: al3B.id, subjectId: subApt.id, facultyId: facRammanohar.id, periodsPerWeek: 1, sessionPattern: [1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: al3B.id, subjectId: subEoi.id, facultyId: facSutiRaj.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },

        // AL-III(C)
        { termId: term.id, studentGroupId: al3C.id, subjectId: subTc.id, facultyId: facSuhavana.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: al3C.id, subjectId: subOopm.id, facultyId: facApurve.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: al3C.id, subjectId: subDs.id, facultyId: facUmesh.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: al3C.id, subjectId: subIps.id, facultyId: facGarima.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: al3C.id, subjectId: subAi.id, facultyId: facMadhav.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: al3C.id, subjectId: subPyLab.id, facultyId: facRavikesh.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: al3C.id, subjectId: subAiLab.id, facultyId: facNeha.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: al3C.id, subjectId: subOopmLab.id, facultyId: facMonikaRokde.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: al3C.id, subjectId: subSs.id, facultyId: facMonikaRajput.id, periodsPerWeek: 1, sessionPattern: [1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: al3C.id, subjectId: subApt.id, facultyId: facRammanohar.id, periodsPerWeek: 1, sessionPattern: [1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: al3C.id, subjectId: subEoi.id, facultyId: facYogesh.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },

        // AL-III(D)
        { termId: term.id, studentGroupId: al3D.id, subjectId: subIps.id, facultyId: facGarima.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: al3D.id, subjectId: subTc.id, facultyId: facDhamande.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: al3D.id, subjectId: subDs.id, facultyId: facUmesh.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: al3D.id, subjectId: subAi.id, facultyId: facAmarNayak.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: al3D.id, subjectId: subOopm.id, facultyId: facSowjanya.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: al3D.id, subjectId: subAiLab.id, facultyId: facShweta.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: al3D.id, subjectId: subDsLab.id, facultyId: facUmesh.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: al3D.id, subjectId: subPyLab.id, facultyId: facVishalKumar.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: al3D.id, subjectId: subOopmLab.id, facultyId: facMonikaRokde.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: al3D.id, subjectId: subApt.id, facultyId: facNeeraj.id, periodsPerWeek: 1, sessionPattern: [1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: al3D.id, subjectId: subSs.id, facultyId: facDivya.id, periodsPerWeek: 1, sessionPattern: [1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: al3D.id, subjectId: subEoi.id, facultyId: facMeenali.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },

        // CY-III(A)
        { termId: term.id, studentGroupId: cy3A.id, subjectId: subDigs.id, facultyId: facPrachi.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: cy3A.id, subjectId: subTc.id, facultyId: facLeesa.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: cy3A.id, subjectId: subOopm.id, facultyId: facVinita.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: cy3A.id, subjectId: subDs.id, facultyId: facNidhi.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: cy3A.id, subjectId: subFocs.id, facultyId: facRuchi.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: cy3A.id, subjectId: subDsLab.id, facultyId: facNidhi.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: cy3A.id, subjectId: subOopmLab.id, facultyId: facVinita.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: cy3A.id, subjectId: subPyLab.id, facultyId: facRavikesh.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: cy3A.id, subjectId: subDigsLab.id, facultyId: facPrachi.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: cy3A.id, subjectId: subSs.id, facultyId: facAvinashPandey.id, periodsPerWeek: 1, sessionPattern: [1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: cy3A.id, subjectId: subApt.id, facultyId: facNeeraj.id, periodsPerWeek: 1, sessionPattern: [1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: cy3A.id, subjectId: subEoi.id, facultyId: facNidhi.id, periodsPerWeek: 1, sessionPattern: [1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },

        // CY-III(B)
        { termId: term.id, studentGroupId: cy3B.id, subjectId: subTc.id, facultyId: facRachna.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: cy3B.id, subjectId: subDs.id, facultyId: facNidhi.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: cy3B.id, subjectId: subFocs.id, facultyId: facRuchi.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: cy3B.id, subjectId: subDigs.id, facultyId: facPrachi.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: cy3B.id, subjectId: subOopm.id, facultyId: facVinita.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: cy3B.id, subjectId: subDigsLab.id, facultyId: facPrachi.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: cy3B.id, subjectId: subOopmLab.id, facultyId: facVinita.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: cy3B.id, subjectId: subPyLab.id, facultyId: facVishalKumar.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: cy3B.id, subjectId: subDsLab.id, facultyId: facNidhi.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: cy3B.id, subjectId: subSs.id, facultyId: facMonikaRajput.id, periodsPerWeek: 1, sessionPattern: [1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: cy3B.id, subjectId: subApt.id, facultyId: facDigent.id, periodsPerWeek: 1, sessionPattern: [1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: cy3B.id, subjectId: subEoi.id, facultyId: facSukhsagar.id, periodsPerWeek: 1, sessionPattern: [1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },

        // ================= 5TH SEMESTER =================
        // CY-V A
        { termId: term.id, studentGroupId: cy5A.id, subjectId: subIot.id, facultyId: facYogesh.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: cy5A.id, subjectId: subNs.id, facultyId: facNeha.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: cy5A.id, subjectId: subOs.id, facultyId: facFatima.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: cy5A.id, subjectId: subDaa.id, facultyId: facNidhi.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: cy5A.id, subjectId: subDaaLab.id, facultyId: facSukhsagar.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: cy5A.id, subjectId: subIotLab.id, facultyId: facYogesh.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'SPECIALIZED_LAB', requiredEquipment: ['Workstations', 'IoT Kits'] },
        { termId: term.id, studentGroupId: cy5A.id, subjectId: subNsLab.id, facultyId: facNeha.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: cy5A.id, subjectId: subMp.id, facultyId: facNeha.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: cy5A.id, subjectId: subTech.id, facultyId: facRachit.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: cy5A.id, subjectId: subApt.id, facultyId: facNeeraj.id, periodsPerWeek: 1, sessionPattern: [1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: cy5A.id, subjectId: subSs.id, facultyId: facAvinashKaur.id, periodsPerWeek: 1, sessionPattern: [1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: cy5A.id, subjectId: subEoi.id, facultyId: facRuchi.id, periodsPerWeek: 1, sessionPattern: [1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },

        // CY-V B
        { termId: term.id, studentGroupId: cy5B.id, subjectId: subIot.id, facultyId: facYogesh.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: cy5B.id, subjectId: subNs.id, facultyId: facNeha.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: cy5B.id, subjectId: subOs.id, facultyId: facFatima.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: cy5B.id, subjectId: subDaa.id, facultyId: facMohnish.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: cy5B.id, subjectId: subOsLab.id, facultyId: facFatima.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: cy5B.id, subjectId: subDaaLab.id, facultyId: facSukhsagar.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: cy5B.id, subjectId: subNsLab.id, facultyId: facNeha.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: cy5B.id, subjectId: subMp.id, facultyId: facVinita.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: cy5B.id, subjectId: subTech.id, facultyId: facRachit.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: cy5B.id, subjectId: subApt.id, facultyId: facRammanohar.id, periodsPerWeek: 1, sessionPattern: [1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: cy5B.id, subjectId: subSs.id, facultyId: facDivya.id, periodsPerWeek: 1, sessionPattern: [1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: cy5B.id, subjectId: subEoi.id, facultyId: facSowjanya.id, periodsPerWeek: 1, sessionPattern: [1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },

        // AL-V A
        { termId: term.id, studentGroupId: al5A.id, subjectId: subDbms.id, facultyId: facMohnish.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: al5A.id, subjectId: subNlp.id, facultyId: facShweta.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: al5A.id, subjectId: subOs.id, facultyId: facKalpana.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: al5A.id, subjectId: subDl.id, facultyId: facMeenali.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: al5A.id, subjectId: subDlLab.id, facultyId: facMeenali.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: al5A.id, subjectId: subNlpLab.id, facultyId: facShweta.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: al5A.id, subjectId: subDbmsLab.id, facultyId: facMohnish.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: al5A.id, subjectId: subOsLab.id, facultyId: facMadhav.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: al5A.id, subjectId: subMp.id, facultyId: facYogesh.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: al5A.id, subjectId: subTech.id, facultyId: facRachit.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: al5A.id, subjectId: subApt.id, facultyId: facDigent.id, periodsPerWeek: 1, sessionPattern: [1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: al5A.id, subjectId: subSs.id, facultyId: facAvinashKaur.id, periodsPerWeek: 1, sessionPattern: [1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },

        // AL-V B
        { termId: term.id, studentGroupId: al5B.id, subjectId: subNlp.id, facultyId: facShweta.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: al5B.id, subjectId: subDl.id, facultyId: facMeenali.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: al5B.id, subjectId: subDbms.id, facultyId: facMohnish.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: al5B.id, subjectId: subOs.id, facultyId: facMadhav.id, periodsPerWeek: 4, sessionPattern: [1, 1, 1, 1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: al5B.id, subjectId: subDbmsLab.id, facultyId: facMohnish.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: al5B.id, subjectId: subOsLab.id, facultyId: facMadhav.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: al5B.id, subjectId: subDlLab.id, facultyId: facMeenali.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: al5B.id, subjectId: subNlpLab.id, facultyId: facShweta.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: al5B.id, subjectId: subMp.id, facultyId: facApurve.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'COMPUTER_LAB', requiredEquipment: ['Workstations'] },
        { termId: term.id, studentGroupId: al5B.id, subjectId: subTech.id, facultyId: facRachit.id, periodsPerWeek: 2, sessionPattern: [2], preferredRoomType: 'CLASSROOM', requiredEquipment: ['Projector'] },
        { termId: term.id, studentGroupId: al5B.id, subjectId: subApt.id, facultyId: facRammanohar.id, periodsPerWeek: 1, sessionPattern: [1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: al5B.id, subjectId: subSs.id, facultyId: facAvinashKaur.id, periodsPerWeek: 1, sessionPattern: [1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
        { termId: term.id, studentGroupId: al5B.id, subjectId: subEoi.id, facultyId: facMonikaRokde.id, periodsPerWeek: 1, sessionPattern: [1], preferredRoomType: 'CLASSROOM', requiredEquipment: [] },
      ]);

      // 12. Scheduling Rules
      await db.insert(schedulingRules).values([
        { termId: term.id, name: 'Consecutive 2-Period Laboratory Blocks (No Lunch Split)', ruleType: 'LAB_CONTINUITY', config: { minBlockSize: 2, disallowLunchSplit: true }, isEnabled: true },
        { termId: term.id, name: 'Global Shared Faculty Coordination (3rd & 5th Sem)', ruleType: 'SHARED_FACULTY', config: { enforceCrossDepartment: true }, isEnabled: true },
        { termId: term.id, name: 'Balanced Weekly Faculty Workload', ruleType: 'WORKLOAD_BALANCE', config: { weight: 0.22 }, isEnabled: true },
      ]);

      // 13. Calendar Exceptions
      await db.insert(calendarExceptions).values([
        { termId: term.id, date: '2027-01-15', title: 'SIRT Tech & Innovation Symposium', exceptionType: 'EVENT', affectsAll: true, notes: 'Afternoon sessions open for departmental tech showcase' },
        { termId: term.id, date: '2027-01-26', title: 'Republic Day Holiday', exceptionType: 'HOLIDAY', affectsAll: true, notes: 'College closed — weekly classes suspended without auto-shift' },
        { termId: term.id, date: '2027-01-29', title: '3rd & 5th Sem Practical Evaluation', exceptionType: 'EXAM', affectsAll: false, departmentId: cyb.id, notes: 'Lab 5 & Lab 7 reserved for practical assessment' },
      ]);

      // 14. Generate validated college-wide baseline timetable across all 10 sections (3rd + 5th Sem)
      const domain = await loadSchedulingDomainFromDb(term.id);
      const solved = solveTimetable(domain, [], {
        scope: 'ENTIRE_COLLEGE',
        balanceFacultyWorkload: true,
        minimizeStudentGaps: true,
        minimizeFacultyGaps: true,
        variantSeed: 11,
        timeoutMs: 6500,
      });

      const [genJob] = await db
        .insert(generationJobs)
        .values({
          termId: term.id,
          status: solved.validation.isValid ? 'COMPLETED' : 'INFEASIBLE',
          scope: 'ENTIRE_COLLEGE',
          parameters: { seededBaseline: true, reference: 'SIRT Bhopal 3rd & 5th Sem AIML & Cyber Security' },
          qualityScore: solved.score.totalScore,
          alternativeCount: 1,
          diagnostics: solved.diagnostics as unknown as Record<string, unknown>,
          durationMs: solved.diagnostics.elapsedMs,
          createdBy: 'system@campusgrid.edu',
          completedAt: new Date(),
        })
        .returning();

      const [v1] = await db
        .insert(timetableVersions)
        .values({
          termId: term.id,
          versionNumber: 1,
          label: 'SIRT Bhopal · 3rd & 5th Sem (w.e.f 16/11/2026)',
          status: 'PUBLISHED',
          source: 'SOLVER',
          generationJobId: genJob.id,
          qualityScore: solved.score.totalScore,
          validationSummary: solved.validation as unknown as Record<string, unknown>,
          isLocked: false,
          createdBy: 'system@campusgrid.edu',
          approvedBy: 'system@campusgrid.edu',
          publishedAt: new Date(),
        })
        .returning();

      if (solved.sessions.length > 0) {
        await db.insert(timetableSessions).values(
          solved.sessions.map((s) => ({
            versionId: v1.id,
            studentGroupId: s.studentGroupId,
            subjectId: s.subjectId,
            facultyId: s.facultyId,
            roomId: s.roomId,
            courseAssignmentId: s.courseAssignmentId ?? null,
            dayOfWeek: s.dayOfWeek,
            startPeriod: s.startPeriod,
            duration: s.duration,
            sessionType: s.sessionType,
            isLocked: false,
          }))
        );
      }

      await db.insert(auditLogs).values({
        actorEmail: 'system@campusgrid.edu',
        action: 'INITIALIZE_SIRT_3RD_5TH_SEM_TIMETABLE',
        entityType: 'timetable_version',
        entityId: v1.id,
        details: {
          institution: 'Sagar Institute of Research & Technology, Bhopal',
          semesters: [3, 5],
          sectionsCount: 10,
          facultyCount: allFacultyIds.length,
          sessionsCount: solved.sessions.length,
          qualityScore: solved.score.totalScore,
          hardConflicts: solved.validation.hardConflictCount,
        },
      });
    } catch (error) {
      seedPromise = null;
      console.error('Error seeding CAMPUSGRID database:', error);
      throw new Error('Failed to initialize SIRT Bhopal 3rd & 5th Sem catalog.', {
        cause: error,
      });
    }
  })();

  return seedPromise;
}
