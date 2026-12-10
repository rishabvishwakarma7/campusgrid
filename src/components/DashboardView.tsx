import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Cpu,
  FileDown,
  Grid3X3,
  Lock,
  PlayCircle,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { BootstrapData, NavPageId } from '../types/campus.ts';
import { NeuButton, NeuCard, NeuProgress } from './ui/NeuPrimitives.tsx';

interface DashboardViewProps {
  data: BootstrapData;
  onNavigate: (page: NavPageId) => void;
  onOpenDemoGuide: (demoId?: string) => void;
  onRunCollegeSolver: () => Promise<void>;
  isGenerating: boolean;
}

export function DashboardView({
  data,
  onNavigate,
  onOpenDemoGuide,
  onRunCollegeSolver,
  isGenerating,
}: DashboardViewProps) {
  const version = data.selectedVersion;
  const validation = data.validation;
  const score = data.score;
  const lockedCount = data.sessions.filter((s) => s.isLocked).length;

  const totalWeeklyPeriodsRequired = data.courseAssignments.reduce(
    (sum, a) => sum + a.periodsPerWeek,
    0
  );
  const totalScheduledPeriods = data.sessions.reduce((sum, s) => sum + s.duration, 0);

  return (
    <div className="space-y-6">
      {/* Hero Operations Row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-stretch">
        <NeuCard variant="container" padding="lg" className="xl:col-span-2 flex flex-col justify-between">
          <div>
            <div className="text-xs font-medium text-[#777872]">
              {data.activeTerm.name} · Academic Year {data.activeTerm.academicYear}
            </div>
            <h1 className="mt-2 text-2xl sm:text-3xl font-bold text-[#242522] tracking-tight [text-wrap:balance]">
              College-Wide Scheduling Control Center
            </h1>
            <p className="mt-2.5 text-[15px] text-[#777872] max-w-2xl leading-relaxed">
              Manage 3rd and 5th semester timetables, export formatted weekly PDFs directly to students, auto-generate conflict-free schedules, or walk through interactive demos.
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <NeuButton variant="primary" onClick={() => onNavigate('timetable-management')}>
              <SlidersHorizontal className="w-4 h-4 text-[#242522]" />
              <span>Manage Timetable</span>
            </NeuButton>
            <NeuButton variant="secondary" onClick={() => onNavigate('student-pdf-export')}>
              <FileDown className="w-4 h-4 text-[#242522]" />
              <span>Export Student PDFs</span>
            </NeuButton>
            <NeuButton variant="secondary" onClick={() => onOpenDemoGuide('student-pdf')}>
              <PlayCircle className="w-4 h-4 text-[#242522]" />
              <span>Interactive Feature Demo</span>
            </NeuButton>
            <NeuButton
              variant="secondary"
              disabled={isGenerating}
              onClick={onRunCollegeSolver}
            >
              <Cpu className="w-4 h-4 text-[#242522]" />
              <span>{isGenerating ? 'Optimizing...' : 'Auto-Generate'}</span>
            </NeuButton>
          </div>
        </NeuCard>

        {/* Active Timetable Status Highlight Card */}
        <NeuCard variant="container" padding="lg" className="flex flex-col justify-between bg-[#F8F7F2]">
          <div>
            <div className="flex items-center justify-between text-xs text-[#777872]">
              <span className="font-medium">Active Workspace Version</span>
              <span className="font-mono tabular-nums font-bold text-[#242522] px-2.5 py-0.5 rounded-[8px] bg-[#9BECCE]">
                v{version?.versionNumber ?? 1}
              </span>
            </div>
            <div className="mt-3 text-lg font-bold text-[#242522] truncate">
              {version?.label ?? 'No Timetable Selected'}
            </div>
            <div
              className={`mt-2.5 px-3 py-2 rounded-[12px] flex items-center gap-2 text-xs font-semibold ${
                validation?.isValid ? 'bg-[#A5E5CF]/65 text-[#242522]' : 'bg-[#F3D98B]/75 text-[#242522]'
              }`}
            >
              {validation?.isValid ? (
                <CheckCircle2 className="w-4 h-4 text-[#242522] shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-[#242522] shrink-0" />
              )}
              <span>
                {version?.status ?? 'DRAFT'} ·{' '}
                {validation?.isValid
                  ? 'All 12 Hard Constraints Verified'
                  : `${validation?.hardConflictCount ?? 0} Conflict(s) Detected`}
              </span>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-[#E2E0D8] grid grid-cols-3 gap-3 text-center">
            <div className="p-2.5 rounded-[12px] neu-inset">
              <div className="text-[11px] text-[#777872]">Quality</div>
              <div className="mt-0.5 text-lg font-bold font-mono tabular-nums text-[#242522]">
                {score?.totalScore ?? version?.qualityScore ?? 0}%
              </div>
            </div>
            <div className="p-2.5 rounded-[12px] neu-inset">
              <div className="text-[11px] text-[#777872]">Scheduled</div>
              <div className="mt-0.5 text-lg font-bold font-mono tabular-nums text-[#242522]">
                {totalScheduledPeriods}/{totalWeeklyPeriodsRequired}
              </div>
            </div>
            <div className="p-2.5 rounded-[12px] neu-inset">
              <div className="text-[11px] text-[#777872]">Locked</div>
              <div className="mt-0.5 text-lg font-bold font-mono tabular-nums text-[#242522] flex items-center justify-center gap-1">
                <Lock className="w-3.5 h-3.5 text-[#777872]" />
                <span>{lockedCount}</span>
              </div>
            </div>
          </div>
        </NeuCard>
      </div>

      {/* Easy-Access Task Launchers & Live Demos */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <NeuCard variant="raised" padding="sm" className="flex flex-col justify-between gap-4 hover:-translate-y-0.5">
          <div>
            <div className="flex items-center justify-between">
              <span className="w-9 h-9 rounded-[12px] bg-[#9BECCE] flex items-center justify-center">
                <FileDown className="w-4 h-4 text-[#242522]" />
              </span>
              <button
                type="button"
                onClick={() => onOpenDemoGuide('student-pdf')}
                className="text-xs font-semibold text-[#242522] hover:underline cursor-pointer"
              >
                How to use →
              </button>
            </div>
            <h3 className="mt-3 text-sm font-bold text-[#242522]">Direct Student PDFs</h3>
            <p className="mt-1 text-xs text-[#777872] leading-relaxed">
              Export 3rd & 5th Sem student PDFs or share the live student link.
            </p>
          </div>
          <NeuButton
            variant="secondary"
            size="sm"
            onClick={() => onNavigate('student-pdf-export')}
            className="w-full justify-between"
          >
            <span>Open Exporter</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#242522]" />
          </NeuButton>
        </NeuCard>

        <NeuCard variant="raised" padding="sm" className="flex flex-col justify-between gap-4 hover:-translate-y-0.5">
          <div>
            <div className="flex items-center justify-between">
              <span className="w-9 h-9 rounded-[12px] bg-[#9BECCE] flex items-center justify-center">
                <Grid3X3 className="w-4 h-4 text-[#242522]" />
              </span>
              <button
                type="button"
                onClick={() => onOpenDemoGuide('visual-editor')}
                className="text-xs font-semibold text-[#242522] hover:underline cursor-pointer"
              >
                How to use →
              </button>
            </div>
            <h3 className="mt-3 text-sm font-bold text-[#242522]">Visual Grid Editor</h3>
            <p className="mt-1 text-xs text-[#777872] leading-relaxed">
              Drag-and-drop class blocks, swap slots, or bulk-move entire days.
            </p>
          </div>
          <NeuButton
            variant="secondary"
            size="sm"
            onClick={() => onNavigate('editor')}
            className="w-full justify-between"
          >
            <span>Open Grid Editor</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#242522]" />
          </NeuButton>
        </NeuCard>

        <NeuCard variant="raised" padding="sm" className="flex flex-col justify-between gap-4 hover:-translate-y-0.5">
          <div>
            <div className="flex items-center justify-between">
              <span className="w-9 h-9 rounded-[12px] bg-[#9BECCE] flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-[#242522]" />
              </span>
              <button
                type="button"
                onClick={() => onOpenDemoGuide('ai-copilot')}
                className="text-xs font-semibold text-[#242522] hover:underline cursor-pointer"
              >
                How to use →
              </button>
            </div>
            <h3 className="mt-3 text-sm font-bold text-[#242522]">AI Schedule Copilot</h3>
            <p className="mt-1 text-xs text-[#777872] leading-relaxed">
              Adjust teachers or labs in plain English with zero-conflict validation.
            </p>
          </div>
          <NeuButton
            variant="secondary"
            size="sm"
            onClick={() => onNavigate('copilot')}
            className="w-full justify-between"
          >
            <span>Open AI Copilot</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#242522]" />
          </NeuButton>
        </NeuCard>

        <NeuCard variant="raised" padding="sm" className="flex flex-col justify-between gap-4 hover:-translate-y-0.5">
          <div>
            <div className="flex items-center justify-between">
              <span className="w-9 h-9 rounded-[12px] bg-[#9BECCE] flex items-center justify-center">
                <CalendarDays className="w-4 h-4 text-[#242522]" />
              </span>
              <button
                type="button"
                onClick={() => onOpenDemoGuide('manage-timetable')}
                className="text-xs font-semibold text-[#242522] hover:underline cursor-pointer"
              >
                How to use →
              </button>
            </div>
            <h3 className="mt-3 text-sm font-bold text-[#242522]">Monthly & Holidays</h3>
            <p className="mt-1 text-xs text-[#777872] leading-relaxed">
              Project weekly classes across the month and add date-specific overrides.
            </p>
          </div>
          <NeuButton
            variant="secondary"
            size="sm"
            onClick={() => onNavigate('monthly-timetable')}
            className="w-full justify-between"
          >
            <span>View Calendar</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#242522]" />
          </NeuButton>
        </NeuCard>
      </div>

      {/* 4-Column Academic Readiness KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('departments')}
          className="text-left neu-card p-5 hover:-translate-y-0.5 cursor-pointer"
        >
          <div className="text-xs text-[#777872] font-medium">Academic Structure</div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-[#242522]">
            {data.departments.length} Depts · {data.studentGroups.length} Sections
          </div>
          <div className="mt-1 text-xs text-[#777872]">
            {data.programs.length} programs · {data.subjects.length} subjects
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('faculty-workload')}
          className="text-left neu-card p-5 hover:-translate-y-0.5 cursor-pointer"
        >
          <div className="text-xs text-[#777872] font-medium">Faculty Roster</div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-[#242522]">
            {data.faculty.length} Active
          </div>
          <div className="mt-1 text-xs text-[#777872]">
            Workload balance score: {score?.workloadBalanceScore ?? 0}/100
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('rooms')}
          className="text-left neu-card p-5 hover:-translate-y-0.5 cursor-pointer"
        >
          <div className="text-xs text-[#777872] font-medium">Classrooms & Labs</div>
          <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-[#242522]">
            {data.rooms.length} Spaces
          </div>
          <div className="mt-1 text-xs text-[#777872]">
            {data.rooms.filter((r) => r.roomType.includes('LAB')).length} labs ·{' '}
            {data.rooms.filter((r) => r.roomType === 'CLASSROOM').length} classrooms
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('conflicts')}
          className="text-left neu-card p-5 hover:-translate-y-0.5 cursor-pointer"
        >
          <div className="text-xs text-[#777872] font-medium">Constraint Diagnostics</div>
          <div
            className={`mt-1.5 text-xl font-bold font-mono tabular-nums ${
              (validation?.hardConflictCount ?? 0) === 0 ? 'text-[#242522]' : 'text-[#9C3B36]'
            }`}
          >
            {validation?.hardConflictCount ?? 0} Conflicts
          </div>
          <div className="mt-1 text-xs text-[#777872]">
            Compactness {score?.studentCompactnessScore ?? 0}% · Rooms{' '}
            {score?.roomUtilizationScore ?? 0}%
          </div>
        </button>
      </div>

      {/* Workload & Recent Versions Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Faculty Workload Snapshot */}
        <NeuCard variant="raised" padding="md">
          <div className="flex items-center justify-between pb-3.5 border-b border-[#E2E0D8]">
            <div>
              <h2 className="text-sm font-bold text-[#242522]">Faculty Weekly Workload</h2>
              <p className="text-xs text-[#777872]">Assigned periods vs maximum weekly cap</p>
            </div>
            <NeuButton variant="ghost" size="sm" onClick={() => onNavigate('faculty-workload')}>
              <span>View all</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </NeuButton>
          </div>
          <div className="mt-4 space-y-3.5">
            {(score?.facultyWorkloadStats ?? []).slice(0, 6).map((fw) => (
              <div key={fw.facultyId} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#242522] truncate">{fw.name}</span>
                  <span className="font-mono tabular-nums text-[#777872] shrink-0">
                    {fw.assignedPeriods} / {fw.maxPeriods}p ({fw.utilizationPct}%)
                  </span>
                </div>
                <NeuProgress
                  value={fw.utilizationPct}
                  tone={
                    fw.utilizationPct > 100
                      ? 'error'
                      : fw.utilizationPct >= 85
                      ? 'warning'
                      : 'mint'
                  }
                />
              </div>
            ))}
          </div>
        </NeuCard>

        {/* Version & Audit History */}
        <NeuCard variant="raised" padding="md">
          <div className="flex items-center justify-between pb-3.5 border-b border-[#E2E0D8]">
            <div>
              <h2 className="text-sm font-bold text-[#242522]">Timetable Version History</h2>
              <p className="text-xs text-[#777872]">Draft, approved, and published snapshots</p>
            </div>
            <NeuButton variant="ghost" size="sm" onClick={() => onNavigate('versions')}>
              <span>Manage versions</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </NeuButton>
          </div>
          <div className="mt-3 divide-y divide-[#E2E0D8]">
            {data.timetableVersions.slice(0, 5).map((v) => (
              <div key={v.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#242522] truncate">
                    v{v.versionNumber} · {v.label}
                  </div>
                  <div className="text-[11px] text-[#777872] font-mono tabular-nums mt-0.5">
                    {v.status} · {v.source} · Score {v.qualityScore}%
                  </div>
                </div>
                <div className="text-[11px] font-mono tabular-nums text-[#777872] whitespace-nowrap shrink-0">
                  {new Date(v.createdAt).toLocaleDateString()}
                </div>
              </div>
            ))}
          </div>
        </NeuCard>
      </div>
    </div>
  );
}
