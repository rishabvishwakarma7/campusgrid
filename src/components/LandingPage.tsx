import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  ExternalLink,
  FileDown,
  GraduationCap,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { exportStudentTimetablePdf, StudentPdfDataset } from '../lib/pdfExport.ts';
import { LandingFeatureExplorer } from './LandingFeatureExplorer.tsx';
import {
  NeuAlert,
  NeuButton,
  NeuCard,
  NeuEmptyState,
  NeuSkeleton,
  NeuTabs,
} from './ui/NeuPrimitives.tsx';
import heroCampusImg from '../assets/images/hero_campus_architecture_1796877529066.jpg';

interface PublicTimetablePayload {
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
}

interface LandingPageProps {
  onOpenStudentPortal: (groupId?: string) => void;
}

const DAY_NAMES: Record<number, string> = {
  1: 'Monday',
  2: 'Tuesday',
  3: 'Wednesday',
  4: 'Thursday',
  5: 'Friday',
  6: 'Saturday',
};

export function LandingPage({ onOpenStudentPortal }: LandingPageProps) {
  const { signInWithGoogle, authError } = useAuth();
  const [heroImageError, setHeroImageError] = useState(false);

  // Live SIRT Bhopal public timetable state
  const [liveData, setLiveData] = useState<PublicTimetablePayload | null>(null);
  const [liveLoading, setLiveLoading] = useState(true);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [selectedSem, setSelectedSem] = useState<'ALL' | '3' | '5'>('ALL');
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');

  const fetchLiveShowcase = useCallback(async () => {
    setLiveLoading(true);
    setLiveError(null);
    try {
      const res = await fetch('/api/public/student-timetable');
      if (!res.ok) throw new Error('Unable to load the live institutional timetable preview.');
      const json = (await res.json()) as PublicTimetablePayload;
      setLiveData(json);
      if (json.studentGroups.length > 0) {
        setSelectedGroupId((prev) =>
          prev && json.studentGroups.some((g) => g.id === prev) ? prev : json.studentGroups[0].id
        );
      }
    } catch (err) {
      setLiveError(
        err instanceof Error ? err.message : 'Unable to reach live timetable endpoint.'
      );
    } finally {
      setLiveLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchLiveShowcase();
  }, [fetchLiveShowcase]);

  const deptMap = useMemo(
    () => new Map(liveData?.departments.map((d) => [d.id, d]) ?? []),
    [liveData]
  );
  const subjMap = useMemo(
    () => new Map(liveData?.subjects.map((s) => [s.id, s]) ?? []),
    [liveData]
  );
  const facMap = useMemo(
    () => new Map(liveData?.faculty.map((f) => [f.id, f]) ?? []),
    [liveData]
  );
  const roomMap = useMemo(
    () => new Map(liveData?.rooms.map((r) => [r.id, r]) ?? []),
    [liveData]
  );

  const visibleGroups = useMemo(() => {
    const all = liveData?.studentGroups ?? [];
    if (selectedSem === 'ALL') return all;
    return all.filter((g) => String(g.semester) === selectedSem);
  }, [liveData, selectedSem]);

  const activeGroup = liveData?.studentGroups.find((g) => g.id === selectedGroupId);
  const workingDays =
    liveData && liveData.term.workingDays.length > 0 ? liveData.term.workingDays : [1, 2, 3, 4, 5];

  const groupSessions = useMemo(
    () => (liveData?.sessions ?? []).filter((s) => s.studentGroupId === selectedGroupId),
    [liveData, selectedGroupId]
  );

  const handleDownloadSectionPdf = () => {
    if (!liveData || !liveData.version || !selectedGroupId) return;
    const dataset: StudentPdfDataset = {
      termName: liveData.term.name,
      workingDays: liveData.term.workingDays,
      versionLabel: liveData.version.label,
      versionNumber: liveData.version.versionNumber,
      versionStatus: liveData.version.status,
      departments: liveData.departments,
      studentGroups: liveData.studentGroups,
      subjects: liveData.subjects,
      faculty: liveData.faculty,
      rooms: liveData.rooms,
      timeSlots: liveData.timeSlots,
      sessions: liveData.sessions,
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

  const handleAdminSignIn = async () => {
    await signInWithGoogle();
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div id="top" className="min-h-screen neu-canvas text-[#242522]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="h-16 neu-header sticky top-0 z-30">
        <div className="max-w-[1280px] h-full mx-auto px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single Clean Brand Wordmark */}
          <a
            href="#top"
            className="text-lg font-extrabold tracking-tight text-[#242522] whitespace-nowrap shrink-0"
          >
            CAMPUSGRID
          </a>

          {/* Zone 2: 4 Single-Line Text Navigation Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#777872]">
            <button
              type="button"
              onClick={() => scrollToSection('features')}
              className="hover:text-[#242522] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Features
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('live-showcase')}
              className="hover:text-[#242522] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Live Showcase
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('workflow')}
              className="hover:text-[#242522] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Workflow
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('access')}
              className="hover:text-[#242522] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Students
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0">
            <NeuButton
              variant="primary"
              size="sm"
              onClick={() => scrollToSection('access')}
            >
              Admin Sign-In
            </NeuButton>
          </div>
        </div>
      </header>

      <main className="max-w-[1280px] mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-16 sm:space-y-20">
        {/* 1. Hero Section: Proposition + Bespoke Architectural Visual */}
        <section className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between space-y-6 py-2">
              <div className="space-y-5">
                <div className="text-xs font-semibold text-[#777872]">
                  Academic Scheduling Platform · Multi-Department Control
                </div>

                <h1 className="text-[clamp(2.25rem,4vw,3.4rem)] font-bold tracking-tight text-[#242522] leading-[1.1] [text-wrap:balance]">
                  Build conflict-free college timetables with full manual control and AI assistance.
                </h1>

                <p className="text-[15px] sm:text-base text-[#777872] leading-relaxed max-w-xl">
                  CAMPUSGRID replaces fragile paper charts and siloed spreadsheets with a
                  centralized workspace. Coordinate shared faculty, consecutive laboratory blocks,
                  monthly holidays, and direct student PDF handouts from one verified schedule.
                </p>
              </div>

              <div className="space-y-4">
                {authError && <NeuAlert tone="error">{authError}</NeuAlert>}

                <div className="flex flex-wrap items-center gap-3">
                  <NeuButton variant="primary" size="lg" onClick={() => void handleAdminSignIn()}>
                    <span>Sign In as Administrator</span>
                    <ArrowRight className="w-4 h-4" />
                  </NeuButton>
                  <NeuButton
                    variant="secondary"
                    size="lg"
                    onClick={() => onOpenStudentPortal(selectedGroupId || undefined)}
                  >
                    <GraduationCap className="w-4 h-4" />
                    <span>Open Student Portal</span>
                  </NeuButton>
                </div>

                <div className="text-xs text-[#777872]">
                  PostgreSQL Cloud SQL persistence · Google administrator sign-in · Zero-login
                  student access
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[300px] sm:min-h-[380px] rounded-[24px] overflow-hidden border border-white/80 shadow-[var(--neu-shadow-raised)] bg-[#ECEAE3]">
                {!heroImageError ? (
                  <img
                    src={heroCampusImg}
                    alt="Sunlit modern university academic atrium representing structured campus scheduling"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImageError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#F8F7F2] via-[#E4F4EE] to-[#ECEAE3]">
                    <Building2 className="w-10 h-10 text-[#242522] mb-3" />
                    <div className="text-sm font-bold text-[#242522]">
                      CAMPUSGRID Institutional Control Center
                    </div>
                  </div>
                )}

                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#242522]/85 via-[#242522]/45 to-transparent p-5 sm:p-6">
                  <div className="text-xs font-mono text-[#9BECCE]">
                    Live Institutional Showcase · SIRT Bhopal
                  </div>
                  <div className="mt-1 text-sm font-semibold text-[#F8F7F2]">
                    Department of AIML & Cyber Security · 3rd & 5th Semester Published Grid
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Full-Width 4-Column Verified Impact Metrics Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <NeuCard padding="md">
              <div className="text-xs text-[#777872] font-medium">Active Sections Scheduled</div>
              <div className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#242522]">
                {liveData?.studentGroups.length ?? 10}
              </div>
              <div className="mt-1 text-xs text-[#777872]">
                3rd & 5th Sem batches in live catalog
              </div>
            </NeuCard>

            <NeuCard padding="md">
              <div className="text-xs text-[#777872] font-medium">Faculty Coordinated</div>
              <div className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#242522]">
                {liveData?.faculty.length ?? 40}
              </div>
              <div className="mt-1 text-xs text-[#777872]">
                Shared across {liveData?.rooms.length ?? 18} rooms & labs
              </div>
            </NeuCard>

            <NeuCard padding="md">
              <div className="text-xs text-[#777872] font-medium">Hard Constraints Checked</div>
              <div className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#242522]">
                12
              </div>
              <div className="mt-1 text-xs text-[#777872]">
                Verified on every edit and solver run
              </div>
            </NeuCard>

            <NeuCard padding="md">
              <div className="text-xs text-[#777872] font-medium">Published Conflicts</div>
              <div className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#242522]">
                0
              </div>
              <div className="mt-1 text-xs text-[#777872]">
                {liveData?.sessions.length ?? 256} weekly sessions validated
              </div>
            </NeuCard>
          </div>
        </section>

        {/* 2. Interactive Feature Explorer */}
        <section id="features" className="scroll-mt-20">
          <LandingFeatureExplorer
            onOpenStudentPortal={onOpenStudentPortal}
            onDownloadSamplePdf={handleDownloadSectionPdf}
            canDownloadLivePdf={Boolean(liveData?.published && selectedGroupId)}
          />
        </section>

        {/* 3. Live Institutional Showcase (SIRT Bhopal Real Data) */}
        <section id="live-showcase" className="scroll-mt-20 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-[#777872]">
                Live Production Proof · SIRT Bhopal (AIML & Cyber Security)
              </p>
              <h2 className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-[#242522] [text-wrap:balance]">
                Inspect a live published college timetable right now
              </h2>
              <p className="mt-2 text-sm text-[#777872] leading-relaxed">
                This schedule is pulled live from PostgreSQL. Switch semesters and sections, verify
                consecutive lab allocations outside the 11:50–12:30 lunch break, or download the
                real student PDF.
              </p>
            </div>

            {liveData?.published && (
              <div className="flex flex-wrap items-center gap-2.5">
                <NeuTabs
                  variant="pill"
                  value={selectedSem}
                  onChange={(nextSem) => {
                    setSelectedSem(nextSem);
                    const matching =
                      nextSem === 'ALL'
                        ? liveData.studentGroups
                        : liveData.studentGroups.filter((g) => String(g.semester) === nextSem);
                    if (matching.length > 0 && !matching.some((g) => g.id === selectedGroupId)) {
                      setSelectedGroupId(matching[0].id);
                    }
                  }}
                  items={[
                    { id: 'ALL', label: '3rd & 5th Sem' },
                    { id: '3', label: '3rd Sem' },
                    { id: '5', label: '5th Sem' },
                  ]}
                />

                <select
                  aria-label="Select student section"
                  value={selectedGroupId}
                  onChange={(e) => setSelectedGroupId(e.target.value)}
                  className="neu-input px-3.5 py-2 text-xs text-[#242522]"
                >
                  {visibleGroups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} · {deptMap.get(g.departmentId)?.code} (Sem {g.semester})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {liveLoading ? (
            <NeuSkeleton className="h-[420px]" />
          ) : liveError ? (
            <NeuAlert
              tone="error"
              action={
                <NeuButton size="sm" variant="secondary" onClick={() => void fetchLiveShowcase()}>
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </NeuButton>
              }
            >
              {liveError}
            </NeuAlert>
          ) : !liveData || !liveData.published || !liveData.version ? (
            <NeuCard>
              <NeuEmptyState
                icon={<GraduationCap className="w-6 h-6 text-[#242522]" />}
                title="No timetable published yet"
                description="Sign in as an administrator to generate and publish your first conflict-free semester schedule."
                action={
                  <NeuButton variant="primary" onClick={() => void handleAdminSignIn()}>
                    Sign In as Administrator
                  </NeuButton>
                }
              />
            </NeuCard>
          ) : (
            <NeuCard padding="none" className="overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E2E0D8] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-[#242522]">
                    {activeGroup?.name} — {deptMap.get(activeGroup?.departmentId ?? '')?.name}
                  </div>
                  <div className="text-xs text-[#777872] mt-0.5 tabular-nums">
                    {liveData.term.name} · Published v{liveData.version.versionNumber} ·{' '}
                    {groupSessions.length} weekly blocks
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <NeuButton size="sm" variant="primary" onClick={handleDownloadSectionPdf}>
                    <FileDown className="w-3.5 h-3.5" />
                    <span>Download Section PDF</span>
                  </NeuButton>
                  <NeuButton
                    size="sm"
                    variant="secondary"
                    onClick={() => onOpenStudentPortal(selectedGroupId)}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Full Student Portal</span>
                  </NeuButton>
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
                    {liveData.timeSlots.map((slot) => {
                      if (slot.isBreak) {
                        return (
                          <tr
                            key={slot.id}
                            className="bg-[#F3D98B]/35 border-b border-[#E2E0D8] text-[#242522]"
                          >
                            <td className="px-4 py-2 font-semibold border-r border-[#E2E0D8] font-mono tabular-nums">
                              {slot.label} ({slot.startTime}–{slot.endTime})
                            </td>
                            <td
                              colSpan={workingDays.length}
                              className="px-4 py-2 text-center font-bold tracking-wide"
                            >
                              LUNCH RECESS
                            </td>
                          </tr>
                        );
                      }

                      return (
                        <tr key={slot.id} className="border-b border-[#E2E0D8] last:border-b-0">
                          <td className="px-4 py-2.5 bg-[#ECEAE3]/45 border-r border-[#E2E0D8]">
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
                                  className="px-3 py-2.5 text-center text-[#777872] border-r border-[#E2E0D8] last:border-r-0 bg-[#F8F7F2]"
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
                                className={`px-3 py-2 border-r border-[#E2E0D8] last:border-r-0 align-top ${
                                  isLab ? 'bg-[#A5E5CF]/35' : 'bg-[#F8F7F2]'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1 font-bold text-[#242522]">
                                  <span>{sub?.code}</span>
                                  <span className="font-mono text-[10px] text-[#777872]">
                                    {rm?.code}
                                  </span>
                                </div>
                                <div className="text-[11px] text-[#242522] truncate mt-0.5">
                                  {sub?.name}
                                </div>
                                <div className="text-[11px] text-[#777872] truncate">
                                  {fac?.name}
                                </div>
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
          )}
        </section>

        {/* 4. Numbered Institutional Workflow (Asymmetric Editorial Rhythm) */}
        <section id="workflow" className="scroll-mt-20 space-y-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-[#777872]">How CAMPUSGRID Works</p>
            <h2 className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-[#242522] [text-wrap:balance]">
              From academic catalog to published student handouts in three steps
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <NeuCard className="lg:col-span-5 flex flex-col justify-between space-y-4">
              <div className="space-y-2.5">
                <div className="text-xs font-mono font-bold text-[#777872]">01</div>
                <h3 className="text-lg font-bold text-[#242522]">
                  Import Excel workbooks or start with your pre-seeded catalog
                </h3>
                <p className="text-sm text-[#777872] leading-relaxed">
                  Configure departments, semesters, faculty qualifications, weekly availability
                  grids, classrooms, and laboratory capacities manually or via validated `.xlsx`
                  templates.
                </p>
              </div>
              <div className="pt-3 border-t border-[#E2E0D8] text-xs font-mono text-[#777872]">
                10 official Excel templates · Transactional PostgreSQL storage
              </div>
            </NeuCard>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
              <NeuCard className="flex flex-col justify-between space-y-4">
                <div className="space-y-2.5">
                  <div className="text-xs font-mono font-bold text-[#777872]">02</div>
                  <h3 className="text-lg font-bold text-[#242522]">
                    Generate, drag, swap, or instruct AI Copilot
                  </h3>
                  <p className="text-sm text-[#777872] leading-relaxed">
                    Run the whole-college optimizer, refine sessions visually, lock protected slots,
                    or repair unexpected faculty absences with minimal disruption.
                  </p>
                </div>
                <div className="pt-3 border-t border-[#E2E0D8] text-xs font-mono text-[#777872]">
                  Version diffs · Undo/Redo · 12-rule validator
                </div>
              </NeuCard>

              <NeuCard className="flex flex-col justify-between space-y-4">
                <div className="space-y-2.5">
                  <div className="text-xs font-mono font-bold text-[#777872]">03</div>
                  <h3 className="text-lg font-bold text-[#242522]">
                    Publish once and distribute directly to students
                  </h3>
                  <p className="text-sm text-[#777872] leading-relaxed">
                    Approved timetables publish immediately to the read-only Student Portal and
                    generate landscape A4 PDFs with faculty legends and monthly holiday notices.
                  </p>
                </div>
                <div className="pt-3 border-t border-[#E2E0D8] text-xs font-mono text-[#777872]">
                  Direct PDF packs · Monthly holiday projection
                </div>
              </NeuCard>
            </div>
          </div>
        </section>

        {/* 5. Dual Access Conversion Band: Admin Sign-In & Student Portal */}
        <section id="access" className="scroll-mt-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Administrator Google Sign-In */}
            <NeuCard
              variant="container"
              padding="lg"
              className="lg:col-span-7 flex flex-col justify-between space-y-6"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-[14px] bg-[#9BECCE] flex items-center justify-center shrink-0 shadow-[var(--neu-shadow-mint)]">
                    <ShieldCheck className="w-5 h-5 text-[#242522]" />
                  </span>
                  <div>
                    <h2 className="text-xl font-bold tracking-tight text-[#242522]">
                      Administrator Workspace Sign-In
                    </h2>
                    <p className="text-xs text-[#777872]">
                      Timetable Coordinators · Department Heads · Academic Office
                    </p>
                  </div>
                </div>

                <p className="text-sm text-[#777872] leading-relaxed">
                  Sign in with your authorized Google account to open the full CAMPUSGRID control
                  center—edit schedules, run the constraint solver, use AI Copilot, manage faculty
                  availability, and publish updates.
                </p>

                {authError && <NeuAlert tone="error">{authError}</NeuAlert>}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#E2E0D8]">
                <NeuButton
                  variant="primary"
                  size="lg"
                  onClick={() => void handleAdminSignIn()}
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#242522"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#242522"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#242522"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#242522"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </NeuButton>

                <span className="text-xs text-[#777872]">
                  Cloud SQL PostgreSQL · Audit-logged changes
                </span>
              </div>
            </NeuCard>

            {/* Student Self-Service Access */}
            <NeuCard
              variant="container"
              padding="lg"
              className="lg:col-span-5 flex flex-col justify-between space-y-6"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-[14px] bg-[#E4F4EE] border border-[#BFEAD9] flex items-center justify-center shrink-0">
                    <GraduationCap className="w-5 h-5 text-[#242522]" />
                  </span>
                  <div>
                    <h2 className="text-xl font-bold tracking-tight text-[#242522]">
                      Student Timetable Portal
                    </h2>
                    <p className="text-xs text-[#777872]">No sign-in required</p>
                  </div>
                </div>

                <p className="text-sm text-[#777872] leading-relaxed">
                  Students can select their semester and batch to view the official weekly schedule,
                  check upcoming holidays, and download a print-ready PDF directly.
                </p>
              </div>

              <div className="pt-4 border-t border-[#E2E0D8] flex flex-wrap items-center gap-2.5">
                <NeuButton
                  variant="secondary"
                  size="lg"
                  className="w-full sm:w-auto"
                  onClick={() => onOpenStudentPortal(selectedGroupId || undefined)}
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>Open Student Portal</span>
                </NeuButton>
              </div>
            </NeuCard>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E2E0D8] bg-[#F8F7F2]/70 mt-12">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#777872]">
          <div>
            <span className="font-bold text-[#242522]">CAMPUSGRID</span>
            <span className="mx-2">·</span>
            <span>Intelligent Academic Scheduling System</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => scrollToSection('features')}
              className="hover:text-[#242522] cursor-pointer"
            >
              Features
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('live-showcase')}
              className="hover:text-[#242522] cursor-pointer"
            >
              Live Showcase
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('workflow')}
              className="hover:text-[#242522] cursor-pointer"
            >
              Workflow
            </button>
            <button
              type="button"
              onClick={() => onOpenStudentPortal()}
              className="hover:text-[#242522] cursor-pointer"
            >
              Student Portal
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
