import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { BootstrapData, SessionPlacement } from '../types/campus.ts';

const DAY_NAMES = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export interface StudentPdfDataset {
  termName: string;
  workingDays: number[];
  versionLabel: string;
  versionNumber: number;
  versionStatus: string;
  departments: Array<{ id: string; code: string; name: string }>;
  studentGroups: Array<{
    id: string;
    departmentId: string;
    semester: number;
    section: string;
    name: string;
    studentCount: number;
  }>;
  subjects: Array<{ id: string; code: string; name: string; sessionType: string }>;
  faculty: Array<{ id: string; name: string }>;
  rooms: Array<{ id: string; code: string; name: string; roomType: string }>;
  timeSlots: Array<{
    periodNumber: number;
    label: string;
    startTime: string;
    endTime: string;
    isBreak: boolean;
  }>;
  sessions: Array<{
    studentGroupId: string;
    subjectId: string;
    facultyId: string;
    roomId: string;
    dayOfWeek: number;
    startPeriod: number;
    duration: number;
    sessionType: string;
  }>;
}

export interface StudentPdfExportOptions {
  groupIds: string[];
  institutionTitle?: string;
  effectiveDateLabel?: string;
  studentNotice?: string;
  includeLegend?: boolean;
  layoutMode?: 'SECTION_WEEKLY' | 'MASTER_NOTICEBOARD';
  fileName?: string;
}

export function toStudentPdfDataset(data: BootstrapData): StudentPdfDataset {
  const version = data.selectedVersion;
  return {
    termName: data.activeTerm.name,
    workingDays: data.activeTerm.workingDays,
    versionLabel: version?.label ?? 'Active Timetable',
    versionNumber: version?.versionNumber ?? 1,
    versionStatus: version?.status ?? 'PUBLISHED',
    departments: data.departments.map((d) => ({ id: d.id, code: d.code, name: d.name })),
    studentGroups: data.studentGroups.map((g) => ({
      id: g.id,
      departmentId: g.departmentId,
      semester: g.semester,
      section: g.section,
      name: g.name,
      studentCount: g.studentCount,
    })),
    subjects: data.subjects.map((s) => ({
      id: s.id,
      code: s.code,
      name: s.name,
      sessionType: s.sessionType,
    })),
    faculty: data.faculty.map((f) => ({ id: f.id, name: f.name })),
    rooms: data.rooms.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      roomType: r.roomType,
    })),
    timeSlots: [...data.timeSlots].sort((a, b) => a.sortOrder - b.sortOrder),
    sessions: data.sessions,
  };
}

export function exportTimetableToPdf(
  data: BootstrapData,
  sessions: SessionPlacement[],
  scopeLabel: string
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const version = data.selectedVersion;

  doc.setFillColor(11, 18, 32);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 56, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text('CAMPUSGRID — Academic Timetable Report', 32, 32);
  doc.setFontSize(9);
  doc.setTextColor(56, 189, 248);
  doc.text(
    `${data.activeTerm.name} · v${version?.versionNumber ?? 1} (${version?.status ?? 'DRAFT'}) · Scope: ${scopeLabel}`,
    32,
    46
  );

  const groupMap = new Map(data.studentGroups.map((g) => [g.id, g]));
  const subjMap = new Map(data.subjects.map((s) => [s.id, s]));
  const facMap = new Map(data.faculty.map((f) => [f.id, f]));
  const roomMap = new Map(data.rooms.map((r) => [r.id, r]));
  const slotMap = new Map(data.timeSlots.map((t) => [t.periodNumber, t]));

  const rows = [...sessions]
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startPeriod - b.startPeriod)
    .map((s) => {
      const grp = groupMap.get(s.studentGroupId);
      const sub = subjMap.get(s.subjectId);
      const fac = facMap.get(s.facultyId);
      const rm = roomMap.get(s.roomId);
      const st = slotMap.get(s.startPeriod);
      const et = slotMap.get(s.startPeriod + s.duration - 1);
      return [
        DAY_NAMES[s.dayOfWeek] || `Day ${s.dayOfWeek}`,
        s.duration > 1 ? `P${s.startPeriod}–P${s.startPeriod + s.duration - 1}` : `P${s.startPeriod}`,
        st && et ? `${st.startTime}–${et.endTime}` : '',
        grp?.name ?? '',
        `${sub?.code ?? ''} ${sub?.name ?? ''}`,
        fac?.name ?? '',
        rm?.code ?? '',
        s.sessionType,
        s.isLocked ? 'Locked' : 'Open',
      ];
    });

  autoTable(doc, {
    startY: 72,
    head: [['Day', 'Periods', 'Time', 'Group', 'Subject', 'Faculty', 'Room', 'Type', 'Lock']],
    body: rows,
    styles: { fontSize: 8, cellPadding: 4 },
    headStyles: { fillColor: [17, 24, 39], textColor: 255 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  doc.save(`CAMPUSGRID_v${version?.versionNumber ?? 1}_${scopeLabel.replace(/\s+/g, '_')}.pdf`);
}

export function exportStudentTimetablePdf(
  dataset: StudentPdfDataset,
  options: StudentPdfExportOptions
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const deptMap = new Map(dataset.departments.map((d) => [d.id, d]));
  const subjMap = new Map(dataset.subjects.map((s) => [s.id, s]));
  const facMap = new Map(dataset.faculty.map((f) => [f.id, f]));
  const roomMap = new Map(dataset.rooms.map((r) => [r.id, r]));

  const targetGroups =
    options.groupIds.length > 0
      ? dataset.studentGroups.filter((g) => options.groupIds.includes(g.id))
      : dataset.studentGroups;

  const workingDays =
    dataset.workingDays.length > 0 ? dataset.workingDays : [1, 2, 3, 4, 5];

  const instTitle =
    options.institutionTitle?.trim() ||
    'Sagar Institute of Research & Technology, Bhopal · Dept. of AIML & Cyber Security';
  const effectiveLabel = options.effectiveDateLabel?.trim() || 'w.e.f 16/11/2026';
  const noticeText =
    options.studentNotice?.trim() ||
    '75% attendance mandatory · Lab batches must report 5 minutes before scheduled practical periods.';

  if (options.layoutMode === 'MASTER_NOTICEBOARD') {
    // Master multi-section matrix (similar to college noticeboard sheet)
    const groupsToShow = targetGroups.slice(0, 6);
    doc.setFillColor(11, 18, 32);
    doc.rect(0, 0, pageWidth, 56, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(13.5);
    doc.text(instTitle, 28, 24);
    doc.setFontSize(9);
    doc.setTextColor(56, 189, 248);
    doc.text(
      `Master Student Noticeboard Timetable · ${dataset.termName} · ${effectiveLabel} · v${dataset.versionNumber}`,
      28,
      42
    );

    const head = [
      'Day',
      'Time',
      'Period',
      ...groupsToShow.map((g) => g.name),
    ];

    const body: Array<Array<string | { content: string; colSpan?: number; styles?: Record<string, unknown> }>> = [];
    for (const day of workingDays) {
      for (const slot of dataset.timeSlots) {
        if (slot.isBreak) {
          body.push([
            DAY_NAMES[day]?.slice(0, 3) ?? `D${day}`,
            `${slot.startTime}–${slot.endTime}`,
            slot.label,
            {
              content: 'LUNCH RECESS',
              colSpan: groupsToShow.length,
              styles: {
                halign: 'center',
                fillColor: [254, 243, 199],
                textColor: [146, 64, 14],
                fontStyle: 'bold',
              },
            },
          ]);
          continue;
        }

        const row: Array<string | { content: string; styles?: Record<string, unknown> }> = [
          slot.periodNumber === 1 ? DAY_NAMES[day] ?? `Day ${day}` : '',
          `${slot.startTime}–${slot.endTime}`,
          slot.label.replace('Period ', ''),
        ];

        for (const grp of groupsToShow) {
          const hit = dataset.sessions.find(
            (s) =>
              s.studentGroupId === grp.id &&
              s.dayOfWeek === day &&
              slot.periodNumber >= s.startPeriod &&
              slot.periodNumber < s.startPeriod + s.duration
          );
          if (!hit) {
            row.push('—');
          } else {
            const sub = subjMap.get(hit.subjectId);
            const fac = facMap.get(hit.facultyId);
            const rm = roomMap.get(hit.roomId);
            const isLab = hit.sessionType === 'PRACTICAL';
            row.push({
              content: `${sub?.code ?? ''} (${rm?.code ?? ''})\n${fac?.name ?? ''}`,
              styles: isLab
                ? { fillColor: [220, 252, 231], textColor: [20, 83, 45] }
                : undefined,
            });
          }
        }
        body.push(row);
      }
    }

    autoTable(doc, {
      startY: 66,
      margin: { left: 24, right: 24, bottom: 32 },
      head: [head],
      body,
      styles: { fontSize: 6.8, cellPadding: 2.5, valign: 'middle', overflow: 'linebreak' },
      headStyles: { fillColor: [17, 24, 39], textColor: 255, fontSize: 7.5 },
      columnStyles: {
        0: { cellWidth: 54, fontStyle: 'bold' },
        1: { cellWidth: 64 },
        2: { cellWidth: 36, halign: 'center' },
      },
    });

    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(noticeText, 28, pageHeight - 16);

    const outName =
      options.fileName ||
      `CAMPUSGRID_Master_Student_Timetable_v${dataset.versionNumber}.pdf`;
    doc.save(outName);
    return;
  }

  // Per-section Weekly Student Handout (1 crisp Landscape A4 page per student section)
  targetGroups.forEach((grp, pageIndex) => {
    if (pageIndex > 0) doc.addPage('a4', 'landscape');
    const dept = deptMap.get(grp.departmentId);
    const groupSessions = dataset.sessions.filter((s) => s.studentGroupId === grp.id);

    // Header band
    doc.setFillColor(11, 18, 32);
    doc.rect(0, 0, pageWidth, 62, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.text(instTitle, 28, 25);
    doc.setFontSize(10);
    doc.setTextColor(56, 189, 248);
    doc.text(
      `Student Class Timetable · Section: ${grp.name} · ${dept?.name ?? ''} · Semester ${grp.semester} · ${effectiveLabel}`,
      28,
      44
    );
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Published Schedule v${dataset.versionNumber} (${dataset.termName})`,
      pageWidth - 28,
      44,
      { align: 'right' }
    );

    const head = ['Time & Period', ...workingDays.map((d) => DAY_NAMES[d] || `Day ${d}`)];
    const body: Array<
      Array<string | { content: string; colSpan?: number; styles?: Record<string, unknown> }>
    > = [];

    for (const slot of dataset.timeSlots) {
      if (slot.isBreak) {
        body.push([
          {
            content: `${slot.label}\n${slot.startTime}–${slot.endTime}`,
            styles: {
              fontStyle: 'bold',
              fillColor: [254, 243, 199],
              textColor: [146, 64, 14],
            },
          },
          {
            content: `LUNCH RECESS (${slot.startTime} – ${slot.endTime})`,
            colSpan: workingDays.length,
            styles: {
              halign: 'center',
              valign: 'middle',
              fontStyle: 'bold',
              fillColor: [254, 243, 199],
              textColor: [146, 64, 14],
            },
          },
        ]);
        continue;
      }

      const row: Array<string | { content: string; styles?: Record<string, unknown> }> = [
        {
          content: `${slot.label}\n${slot.startTime}–${slot.endTime}`,
          styles: { fontStyle: 'bold', fillColor: [241, 245, 249], textColor: [15, 23, 42] },
        },
      ];

      for (const day of workingDays) {
        const hit = groupSessions.find(
          (s) =>
            s.dayOfWeek === day &&
            slot.periodNumber >= s.startPeriod &&
            slot.periodNumber < s.startPeriod + s.duration
        );
        if (!hit) {
          row.push({
            content: 'Free / Self Study',
            styles: { textColor: [148, 163, 184], halign: 'center' },
          });
        } else {
          const sub = subjMap.get(hit.subjectId);
          const fac = facMap.get(hit.facultyId);
          const rm = roomMap.get(hit.roomId);
          const isLab = hit.sessionType === 'PRACTICAL';
          const contNote = hit.startPeriod !== slot.periodNumber ? ' (Lab Cont.)' : '';
          row.push({
            content: `${sub?.code ?? ''}${contNote} · ${rm?.code ?? ''}\n${sub?.name ?? ''}\n${fac?.name ?? ''}`,
            styles: isLab
              ? { fillColor: [220, 252, 231], textColor: [20, 83, 45], fontStyle: 'bold' }
              : { fillColor: [255, 255, 255], textColor: [15, 23, 42] },
          });
        }
      }
      body.push(row);
    }

    autoTable(doc, {
      startY: 74,
      margin: { left: 28, right: 28 },
      head: [head],
      body,
      styles: {
        fontSize: 8,
        cellPadding: 5,
        valign: 'middle',
        lineColor: [203, 213, 225],
        lineWidth: 0.5,
      },
      headStyles: {
        fillColor: [17, 24, 39],
        textColor: 255,
        fontSize: 9,
        halign: 'center',
      },
      columnStyles: {
        0: { cellWidth: 96, halign: 'left' },
      },
    });

    const finalY =
      ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 420) +
      14;

    if (options.includeLegend !== false && finalY < pageHeight - 75) {
      // Unique subject + faculty legend for this section
      const seen = new Map<string, { code: string; name: string; faculty: string; type: string }>();
      for (const s of groupSessions) {
        const sub = subjMap.get(s.subjectId);
        const fac = facMap.get(s.facultyId);
        if (sub && !seen.has(`${sub.id}:${s.facultyId}`)) {
          seen.set(`${sub.id}:${s.facultyId}`, {
            code: sub.code,
            name: sub.name,
            faculty: fac?.name ?? '',
            type: s.sessionType,
          });
        }
      }

      const legendRows = Array.from(seen.values()).map((item) => [
        item.code,
        item.name,
        item.type,
        item.faculty,
      ]);

      if (legendRows.length > 0) {
        autoTable(doc, {
          startY: finalY,
          margin: { left: 28, right: 28, bottom: 28 },
          head: [['Code', 'Subject Title', 'Type', 'Faculty Member']],
          body: legendRows,
          styles: { fontSize: 7.2, cellPadding: 2.5 },
          headStyles: { fillColor: [51, 65, 85], textColor: 255, fontSize: 7.5 },
          alternateRowStyles: { fillColor: [248, 250, 252] },
        });
      }
    }

    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(`Student Notice: ${noticeText}`, 28, pageHeight - 14);
  });

  const defaultName =
    targetGroups.length === 1
      ? `Timetable_${targetGroups[0].name.replace(/\s+/g, '_')}_v${dataset.versionNumber}.pdf`
      : `Student_Timetables_All_Sections_v${dataset.versionNumber}.pdf`;

  doc.save(options.fileName || defaultName);
}
