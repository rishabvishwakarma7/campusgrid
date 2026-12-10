async function getExcelJS() {
  const mod = await import('exceljs');
  return mod.default;
}

export type TemplateEntityKey =
  | 'Departments'
  | 'AcademicPrograms'
  | 'StudentGroups'
  | 'Subjects'
  | 'Faculty'
  | 'FacultySubjects'
  | 'FacultyAvailability'
  | 'Rooms'
  | 'TimeSlots'
  | 'CourseAssignments';

export const TEMPLATE_DEFINITIONS: Record<
  TemplateEntityKey,
  {
    fileName: string;
    columns: string[];
    sampleRow: Array<string | number | boolean>;
  }
> = {
  Departments: {
    fileName: 'Departments.xlsx',
    columns: ['code', 'name', 'head_name'],
    sampleRow: ['AIML', 'Artificial Intelligence & Machine Learning', 'Dr. Priya Nair'],
  },
  AcademicPrograms: {
    fileName: 'AcademicPrograms.xlsx',
    columns: ['department_code', 'code', 'name', 'degree_level', 'duration_semesters'],
    sampleRow: ['CY', 'BTECH-CY', 'B.Tech Cyber Security', 'Undergraduate', 8],
  },
  StudentGroups: {
    fileName: 'StudentGroups.xlsx',
    columns: ['department_code', 'program_code', 'semester', 'section', 'name', 'student_count'],
    sampleRow: ['CY', 'BTECH-CY', 5, 'C', 'CY-V C', 58],
  },
  Subjects: {
    fileName: 'Subjects.xlsx',
    columns: [
      'department_code',
      'code',
      'name',
      'session_type',
      'weekly_hours',
      'preferred_room_type',
      'required_equipment',
    ],
    sampleRow: ['AL', 'ML501', 'Machine Learning', 'THEORY', 4, 'CLASSROOM', 'Projector'],
  },
  Faculty: {
    fileName: 'Faculty.xlsx',
    columns: [
      'employee_code',
      'name',
      'email',
      'department_code',
      'designation',
      'max_weekly_periods',
    ],
    sampleRow: ['SIRT-123', 'Prof. Ankit Verma', 'ankit.verma@sirtbhopal.edu', 'CY', 'Assistant Professor', 18],
  },
  FacultySubjects: {
    fileName: 'FacultySubjects.xlsx',
    columns: ['employee_code', 'subject_code', 'proficiency_level'],
    sampleRow: ['SIRT-101', 'IOT', 'PRIMARY'],
  },
  FacultyAvailability: {
    fileName: 'FacultyAvailability.xlsx',
    columns: ['employee_code', 'day_of_week', 'period_number', 'status'],
    sampleRow: ['SIRT-102', 3, 1, 'UNAVAILABLE'],
  },
  Rooms: {
    fileName: 'Rooms.xlsx',
    columns: [
      'code',
      'name',
      'building',
      'room_type',
      'capacity',
      'equipment',
      'department_code',
    ],
    sampleRow: ['CR-11', 'Classroom CR-11', 'AIML & Cyber Block', 'CLASSROOM', 65, 'Projector,Smart Board', 'CY'],
  },
  TimeSlots: {
    fileName: 'TimeSlots.xlsx',
    columns: ['period_number', 'label', 'start_time', 'end_time', 'is_break', 'is_afternoon'],
    sampleRow: [1, 'Period I', '08:30', '09:20', false, false],
  },
  CourseAssignments: {
    fileName: 'CourseAssignments.xlsx',
    columns: [
      'student_group_name',
      'subject_code',
      'faculty_employee_code',
      'periods_per_week',
      'session_pattern',
      'preferred_room_type',
    ],
    sampleRow: ['CY-V A', 'IOT', 'SIRT-101', 4, '1,1,1,1', 'CLASSROOM'],
  },
};

export async function generateTemplateWorkbook(entity: TemplateEntityKey): Promise<Buffer> {
  const ExcelJS = await getExcelJS();
  const def = TEMPLATE_DEFINITIONS[entity];
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(entity);
  ws.addRow(def.columns);
  ws.addRow(def.sampleRow);
  ws.getRow(1).font = { bold: true };
  def.columns.forEach((col, i) => {
    ws.getColumn(i + 1).width = Math.max(col.length + 6, 18);
  });
  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function parseExcelBuffer(buffer: Buffer): Promise<{
  headers: string[];
  rows: Array<Record<string, string>>;
}> {
  const ExcelJS = await getExcelJS();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  const ws = wb.worksheets[0];
  if (!ws) {
    throw new Error('Uploaded Excel workbook has no worksheets.');
  }

  const headers: string[] = [];
  const rows: Array<Record<string, string>> = [];

  ws.eachRow((row, rowNumber) => {
    const values = row.values as Array<unknown>;
    if (rowNumber === 1) {
      for (let i = 1; i < values.length; i++) {
        headers.push(String(values[i] ?? '').trim());
      }
    } else {
      const obj: Record<string, string> = {};
      let hasData = false;
      for (let i = 1; i <= headers.length; i++) {
        const key = headers[i - 1];
        if (!key) continue;
        const val = values[i];
        const strVal =
          val && typeof val === 'object' && 'text' in val
            ? String((val as { text: unknown }).text ?? '').trim()
            : String(val ?? '').trim();
        if (strVal !== '') hasData = true;
        obj[key] = strVal;
      }
      if (hasData) rows.push(obj);
    }
  });

  return { headers, rows };
}

export async function exportTimetableToExcelBuffer(params: {
  versionLabel: string;
  termName: string;
  sessions: Array<{
    dayName: string;
    periodLabel: string;
    timeRange: string;
    groupName: string;
    departmentName: string;
    subjectCode: string;
    subjectName: string;
    facultyName: string;
    roomCode: string;
    sessionType: string;
    duration: number;
    isLocked: boolean;
  }>;
}): Promise<Buffer> {
  const ExcelJS = await getExcelJS();
  const wb = new ExcelJS.Workbook();
  wb.creator = 'CAMPUSGRID';
  const ws = wb.addWorksheet('Master Timetable');

  ws.addRow([`CAMPUSGRID — ${params.versionLabel} (${params.termName})`]);
  ws.getRow(1).font = { bold: true, size: 13 };
  ws.addRow([]);

  const headers = [
    'Day',
    'Period',
    'Time',
    'Student Group',
    'Department',
    'Subject Code',
    'Subject Name',
    'Faculty',
    'Room',
    'Type',
    'Duration (Periods)',
    'Locked',
  ];
  const headerRow = ws.addRow(headers);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0B1220' },
  };

  for (const s of params.sessions) {
    ws.addRow([
      s.dayName,
      s.periodLabel,
      s.timeRange,
      s.groupName,
      s.departmentName,
      s.subjectCode,
      s.subjectName,
      s.facultyName,
      s.roomCode,
      s.sessionType,
      s.duration,
      s.isLocked ? 'YES' : 'NO',
    ]);
  }

  headers.forEach((h, idx) => {
    ws.getColumn(idx + 1).width = Math.max(h.length + 5, 16);
  });

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
