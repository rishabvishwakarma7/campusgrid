import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Calendar, FileDown, GraduationCap } from 'lucide-react';
import { exportStudentTimetablePdf, StudentPdfDataset } from '../lib/pdfExport.ts';
import { NeuButton, NeuCard, NeuEmptyState, NeuSkeleton } from './ui/NeuPrimitives.tsx';

interface PublicStudentResponse {
  published: boolean;
  term: {
    id: string;
    name: string;
    academicYear: string;
    startDate: string;
    endDate: string;
    workingDays: number[];
  };
  version: {
    id: string;
    versionNumber: number;
    label: string;
    status: string;
    publishedAt: string | null;
  } | null;
  departments: Array<{ id: string; code: string; name: string; headName: string | null }>;
  programs: Array<{ id: string; departmentId: string; code: string; name: string }>;
  studentGroups: Array<{
    id: string;
    departmentId: string;
    programId: string;
    semester: number;
    section: string;
    name: string;
    studentCount: number;
  }>;
  subjects: Array<{
    id: string;
    departmentId: string;
    code: string;
    name: string;
    sessionType: string;
  }>;
  faculty: Array<{ id: string; name: string; departmentId: string; designation: string }>;
  rooms: Array<{ id: string; code: string; name: string; building: string; roomType: string }>;
  timeSlots: Array<{
    id: string;
    periodNumber: number;
    label: string;
    startTime: string;
    endTime: string;
    isBreak: boolean;
    isAfternoon: boolean;
    sortOrder: number;
  }>;
  sessions: Array<{
    id: string;
    studentGroupId: string;
    subjectId: string;
    facultyId: string;
    roomId: string;
    dayOfWeek: number;
    startPeriod: number;
    duration: number;
    sessionType: string;
  }>;
  calendarExceptions: Array<{
    id: string;
    date: string;
    title: string;
    exceptionType: string;
    affectsAll: boolean;
    departmentId: string | null;
    notes: string | null;
  }>;
}

interface StudentPortalViewProps {
  initialGroupId?: string | null;
  onExitStudentMode?: () => void;
}

const DAY_NAMES: Record<number, string> = {
  1: 'Monday',
  2: 'Tuesday',
  3: 'Wednesday',
  4: 'Thursday',
  5: 'Friday',
  6: 'Saturday',
};

export function StudentPortalView({ initialGroupId, onExitStudentMode }: StudentPortalViewProps) {
  const [payload, setPayload] = useState<PublicStudentResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedSemester, setSelectedSemester] = useState<'ALL' | '3' | '5'>('ALL');
  const [selectedGroupId, setSelectedGroupId] = useState<string>(initialGroupId ?? '');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/public/student-timetable');
        if (!res.ok) throw new Error('Unable to fetch published student timetable.');
        const json = (await res.json()) as PublicStudentResponse;
        if (!active) return;
        setPayload(json);
        if (json.studentGroups.length > 0) {
          const validInitial =
            initialGroupId && json.studentGroups.some((g) => g.id === initialGroupId)
              ? initialGroupId
              : json.studentGroups[0].id;
          setSelectedGroupId(validInitial);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load student timetable.');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [initialGroupId]);

  const deptMap = useMemo(
    () => new Map(payload?.departments.map((d) => [d.id, d]) ?? []),
    [payload]
  );
  const subjMap = useMemo(
    () => new Map(payload?.subjects.map((s) => [s.id, s]) ?? []),
    [payload]
  );
  const facMap = useMemo(
    () => new Map(payload?.faculty.map((f) => [f.id, f]) ?? []),
    [payload]
  );
  const roomMap = useMemo(
    () => new Map(payload?.rooms.map((r) => [r.id, r]) ?? []),
    [payload]
  );

  const visibleGroups = useMemo(() => {
    const all = payload?.studentGroups ?? [];
    if (selectedSemester === 'ALL') return all;
    return all.filter((g) => String(g.semester) === selectedSemester);
  }, [payload, selectedSemester]);

  const activeGroup = payload?.studentGroups.find((g) => g.id === selectedGroupId);
  const workingDays =
    payload && payload.term.workingDays.length > 0 ? payload.term.workingDays : [1, 2, 3, 4, 5];

  const handleDownloadMyPdf = () => {
    if (!payload || !payload.version || !selectedGroupId) return;
    const dataset: StudentPdfDataset = {
      termName: payload.term.name,
      workingDays: payload.term.workingDays,
      versionLabel: payload.version.label,
      versionNumber: payload.version.versionNumber,
      versionStatus: payload.version.status,
      departments: payload.departments,
      studentGroups: payload.studentGroups,
      subjects: payload.subjects,
      faculty: payload.faculty,
      rooms: payload.rooms,
      timeSlots: payload.timeSlots,
      sessions: payload.sessions,
    };
    exportStudentTimetablePdf(dataset, {
      groupIds: [selectedGroupId],
      institutionTitle:
        'Sagar Institute of Research & Technology, Bhopal · Dept. of AIML & Cyber Security',
      effectiveDateLabel: 'w.e.f 16/11/2026',
      includeLegend: true,
      layoutMode: 'SECTION_WEEKLY',
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen neu-canvas p-6">
        <div className="max-w-[1280px] mx-auto space-y-5">
          <NeuSkeleton className="h-20" />
          <NeuSkeleton className="h-[460px]" />
        </div>
      </div>
    );
  }

  if (error || !payload || !payload.published || !payload.version) {
    return (
      <div className="min-h-screen neu-canvas flex items-center justify-center p-6">
        <NeuCard variant="container" className="max-w-md w-full">
          <NeuEmptyState
            icon={<GraduationCap className="w-6 h-6 text-[#242522]" />}
            title="Student Timetable Portal"
            description={
              error || 'No published timetable has been released by the administration yet.'
            }
            action={
              onExitStudentMode ? (
                <NeuButton variant="primary" onClick={onExitStudentMode}>
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Return to Admin Workspace</span>
                </NeuButton>
              ) : undefined
            }
          />
        </NeuCard>
      </div>
    );
  }

  const groupSessions = payload.sessions.filter((s) => s.studentGroupId === selectedGroupId);

  return (
    <div className="min-h-screen neu-canvas text-[#242522]">
      <header className="neu-header px-4 sm:px-6 py-4 sticky top-0 z-20">
        <div className="max-w-[1280px] mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[14px] bg-[#9BECCE] text-[#242522] flex items-center justify-center shadow-[var(--neu-shadow-mint)] shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-[#242522]">
                CAMPUSGRID · Student Timetable Portal
              </div>
              <div className="text-xs text-[#777872]">
                {payload.term.name} · Published v{payload.version.versionNumber}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={selectedSemester}
              onChange={(e) => {
                const nextSem = e.target.value as 'ALL' | '3' | '5';
                setSelectedSemester(nextSem);
                const matching =
                  nextSem === 'ALL'
                    ? payload.studentGroups
                    : payload.studentGroups.filter((g) => String(g.semester) === nextSem);
                if (matching.length > 0 && !matching.some((g) => g.id === selectedGroupId)) {
                  setSelectedGroupId(matching[0].id);
                }
              }}
              className="neu-input px-3 py-2 text-xs text-[#242522]"
            >
              <option value="ALL">3rd & 5th Sem</option>
              <option value="3">3rd Sem Only</option>
              <option value="5">5th Sem Only</option>
            </select>

            <select
              value={selectedGroupId}
              onChange={(e) => setSelectedGroupId(e.target.value)}
              className="neu-input px-3 py-2 text-xs text-[#242522]"
            >
              {visibleGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} — {deptMap.get(g.departmentId)?.code} (Sem {g.semester})
                </option>
              ))}
            </select>

            <NeuButton variant="primary" onClick={handleDownloadMyPdf}>
              <FileDown className="w-4 h-4" />
              <span>Download My Timetable PDF</span>
            </NeuButton>

            {onExitStudentMode && (
              <NeuButton variant="secondary" onClick={onExitStudentMode}>
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Admin View</span>
              </NeuButton>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-[1280px] mx-auto p-4 sm:p-6 space-y-6">
        <NeuCard padding="none" className="overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E0D8] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-sm font-bold text-[#242522]">
                Weekly Class Schedule — {activeGroup?.name}
              </h1>
              <p className="text-xs text-[#777872] mt-0.5">
                {deptMap.get(activeGroup?.departmentId ?? '')?.name} · Semester{' '}
                {activeGroup?.semester} · {payload.version.label}
              </p>
            </div>
            <div className="text-xs font-mono tabular-nums text-[#777872]">
              {groupSessions.length} weekly blocks
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs min-w-[780px]">
              <thead>
                <tr className="neu-table-head">
                  <th className="px-4 py-3 text-left font-semibold border-r border-[#E2E0D8] w-36">
                    Period / Time
                  </th>
                  {workingDays.map((d) => (
                    <th
                      key={d}
                      className="px-3 py-3 text-center font-semibold border-r border-[#E2E0D8] last:border-r-0"
                    >
                      {DAY_NAMES[d]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {payload.timeSlots.map((slot) => {
                  if (slot.isBreak) {
                    return (
                      <tr
                        key={slot.id}
                        className="bg-[#F3D98B]/35 border-b border-[#E2E0D8] text-[#242522]"
                      >
                        <td className="px-4 py-2.5 font-semibold border-r border-[#E2E0D8] font-mono tabular-nums">
                          {slot.label} ({slot.startTime}–{slot.endTime})
                        </td>
                        <td
                          colSpan={workingDays.length}
                          className="px-4 py-2.5 text-center font-bold tracking-wide"
                        >
                          LUNCH RECESS
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr key={slot.id} className="border-b border-[#E2E0D8] last:border-b-0">
                      <td className="px-4 py-3 bg-[#ECEAE3]/45 border-r border-[#E2E0D8]">
                        <div className="font-semibold text-[#242522]">{slot.label}</div>
                        <div className="font-mono tabular-nums text-[11px] text-[#777872]">
                          {slot.startTime}–{slot.endTime}
                        </div>
                      </td>
                      {workingDays.map((d) => {
                        const hit = groupSessions.find(
                          (s) =>
                            s.dayOfWeek === d &&
                            slot.periodNumber >= s.startPeriod &&
                            slot.periodNumber < s.startPeriod + s.duration
                        );
                        if (!hit) {
                          return (
                            <td
                              key={`${d}-${slot.periodNumber}`}
                              className="px-3 py-3 text-center text-[#777872] border-r border-[#E2E0D8] last:border-r-0 bg-[#F8F7F2]"
                            >
                              —
                            </td>
                          );
                        }
                        const sub = subjMap.get(hit.subjectId);
                        const fac = facMap.get(hit.facultyId);
                        const rm = roomMap.get(hit.roomId);
                        const isLab = hit.sessionType === 'PRACTICAL';
                        return (
                          <td
                            key={`${d}-${slot.periodNumber}`}
                            className={`px-3 py-2.5 border-r border-[#E2E0D8] last:border-r-0 align-top ${
                              isLab ? 'bg-[#A5E5CF]/35' : 'bg-[#F8F7F2]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 font-bold text-[#242522]">
                              <span>{sub?.code}</span>
                              <span className="font-mono text-[11px] text-[#777872]">{rm?.code}</span>
                            </div>
                            <div className="text-[11px] text-[#242522] mt-0.5">{sub?.name}</div>
                            <div className="text-[11px] text-[#777872] mt-0.5">{fac?.name}</div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </NeuCard>

        {payload.calendarExceptions.length > 0 && (
          <NeuCard className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#242522]">
              <Calendar className="w-4 h-4 text-[#242522]" />
              <span>Upcoming Holidays & Academic Events</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              {payload.calendarExceptions.map((ex) => (
                <NeuCard key={ex.id} variant="subtle" padding="sm" className="space-y-1">
                  <div className="font-mono tabular-nums text-[11px] font-semibold text-[#777872]">
                    {ex.date} · {ex.exceptionType}
                  </div>
                  <div className="font-semibold text-[#242522]">{ex.title}</div>
                  {ex.notes && <div className="text-[#777872] text-[11px]">{ex.notes}</div>}
                </NeuCard>
              ))}
            </div>
          </NeuCard>
        )}
      </main>
    </div>
  );
}
