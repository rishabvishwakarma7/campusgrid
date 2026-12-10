import { useCallback, useEffect, useState } from 'react';
import { Cpu, Menu, PlayCircle, RefreshCw } from 'lucide-react';
import { AcademicManagementView } from './components/AcademicManagementView.tsx';
import { AiCopilotView } from './components/AiCopilotView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import {
  ActiveDemoBanner,
  DemoGuideModal,
  FEATURE_DEMOS,
  FeatureDemoTrack,
} from './components/DemoGuideModal.tsx';
import { ExcelImportView } from './components/ExcelImportView.tsx';
import { FacultyManagementView } from './components/FacultyManagementView.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { MonthlyCalendarView } from './components/MonthlyCalendarView.tsx';
import { ReportsExportsView } from './components/ReportsExportsView.tsx';
import { ResourcesAndSetupView } from './components/ResourcesAndSetupView.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { StudentPortalView } from './components/StudentPortalView.tsx';
import { TimetableEditor } from './components/TimetableEditor.tsx';
import { TimetableManagementView } from './components/TimetableManagementView.tsx';
import { VersionsAndConflictsView } from './components/VersionsAndConflictsView.tsx';
import { NeuAlert, NeuButton, NeuSkeleton } from './components/ui/NeuPrimitives.tsx';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { apiFetch } from './lib/api.ts';
import {
  BootstrapData,
  NavPageId,
  ScoreBreakdown,
  SessionPlacement,
  TimetableVersion,
  ValidationReport,
} from './types/campus.ts';

const PAGE_TITLES: Record<NavPageId, string> = {
  dashboard: 'Dashboard',
  'timetable-management': 'Timetable Management',
  'student-pdf-export': 'Student PDF Exporter',
  editor: 'Drag & Drop Editor',
  copilot: 'AI Schedule Copilot',
  departments: 'Departments',
  programs: 'Academic Programs',
  groups: 'Sections & Batches',
  subjects: 'Subjects',
  'faculty-directory': 'Faculty Roster',
  'faculty-availability': 'Faculty Availability',
  'faculty-workload': 'Faculty Workload',
  rooms: 'Classrooms & Laboratories',
  calendar: 'Holidays & Events',
  assignments: 'Course Assignments',
  'weekly-timetable': 'Weekly Grid',
  'monthly-timetable': 'Monthly Calendar',
  'department-timetable': 'Department Timetable',
  'faculty-timetable': 'Faculty Timetable',
  'room-timetable': 'Room Timetable',
  versions: 'Version History',
  'excel-import': 'Excel Bulk Import',
  conflicts: 'Conflict Check',
  reports: 'Reports & Exports',
  settings: 'Settings & Seed',
};

function CampusGridWorkspace() {
  const { user, loading: authLoading, logout } = useAuth();
  const [studentPortalState, setStudentPortalState] = useState<{
    active: boolean;
    groupId: string | null;
  }>(() => {
    const params = new URLSearchParams(window.location.search);
    return {
      active: params.get('student') === '1',
      groupId: params.get('group'),
    };
  });
  const [activePage, setActivePage] = useState<NavPageId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [data, setData] = useState<BootstrapData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  // Interactive Feature Demo Modal & Active Walkthrough Guide
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [demoModalInitialId, setDemoModalInitialId] = useState<string | null>(null);
  const [activeLiveDemo, setActiveLiveDemo] = useState<FeatureDemoTrack | null>(null);

  const loadWorkspace = useCallback(async () => {
    if (!user) return;
    setLoading((prev) => (data === null ? true : prev));
    setError(null);
    try {
      const payload = await apiFetch<BootstrapData>('/bootstrap');
      setData(payload);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to connect to CAMPUSGRID workspace.'
      );
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      void loadWorkspace();
    } else {
      setData(null);
    }
  }, [user, loadWorkspace]);

  const handleSelectVersion = async (versionId: string) => {
    if (!data) return;
    try {
      const res = await apiFetch<{
        version: TimetableVersion;
        sessions: SessionPlacement[];
        validation: ValidationReport;
        score: ScoreBreakdown;
      }>(`/timetables/${versionId}`);
      setData((prev) =>
        prev
          ? {
              ...prev,
              selectedVersion: res.version,
              sessions: res.sessions,
              validation: res.validation,
              score: res.score,
            }
          : prev
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load timetable version.');
    }
  };

  const handleRunCollegeSolver = async () => {
    if (!data || isGenerating) return;
    setIsGenerating(true);
    setError(null);
    try {
      const res = await apiFetch<{
        version: TimetableVersion;
      }>('/scheduling/generate', {
        method: 'POST',
        body: JSON.stringify({
          termId: data.activeTerm.id,
          baseVersionId: data.selectedVersion?.id,
          scope: 'ENTIRE_COLLEGE',
          preserveLockedSessions: true,
          balanceFacultyWorkload: true,
          alternativesCount: 2,
        }),
      });
      await loadWorkspace();
      await handleSelectVersion(res.version.id);
      setActivePage('editor');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Optimization run failed.');
    } finally {
      setIsGenerating(false);
    }
  };

  const openDemoGuide = (demoId?: string) => {
    setDemoModalInitialId(demoId || FEATURE_DEMOS[0].id);
    setDemoModalOpen(true);
  };

  const handleLaunchDemo = (demo: FeatureDemoTrack) => {
    setDemoModalOpen(false);
    setActiveLiveDemo(demo);
    setActivePage(demo.targetPage);
  };

  if (studentPortalState.active) {
    return (
      <StudentPortalView
        initialGroupId={studentPortalState.groupId}
        onExitStudentMode={() => {
          const url = new URL(window.location.href);
          url.searchParams.delete('student');
          url.searchParams.delete('group');
          window.history.replaceState({}, '', url.toString());
          setStudentPortalState({ active: false, groupId: null });
        }}
      />
    );
  }

  if (authLoading) {
    return (
      <div className="min-h-screen neu-canvas flex items-center justify-center p-6">
        <div className="neu-card px-8 py-6 text-sm font-medium text-[#777872]">
          Initializing CAMPUSGRID workspace...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <LandingPage
        onOpenStudentPortal={(groupId) =>
          setStudentPortalState({ active: true, groupId: groupId ?? null })
        }
      />
    );
  }

  return (
    <div className="min-h-screen flex neu-canvas text-[#242522]">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        onOpenDemoGuide={() => openDemoGuide()}
        conflictCount={data?.validation?.hardConflictCount ?? 0}
        userEmail={user.email || 'admin@campusgrid.edu'}
        onLogout={logout}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Three-Zone Soft Neumorphic Top Bar */}
        <header className="h-16 neu-header px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          {/* Zone 1: Mobile Menu + Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-[12px] neu-btn-secondary text-[#242522] cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-sm font-semibold text-[#242522] whitespace-nowrap truncate">
              <span className="text-[#777872] font-medium">CAMPUSGRID</span>
              <span className="mx-2 text-[#C8C6BE]">/</span>
              <span>{PAGE_TITLES[activePage]}</span>
            </div>
          </div>

          {/* Zone 2: Concise Active Term & Status Metadata */}
          <div className="hidden md:flex items-center gap-2 text-xs text-[#777872] whitespace-nowrap truncate">
            {data ? (
              <>
                <span className="font-semibold text-[#242522]">{data.activeTerm.name}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  v{data.selectedVersion?.versionNumber ?? 1} {data.selectedVersion?.status ?? 'DRAFT'}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    (data.validation?.hardConflictCount ?? 0) === 0
                      ? 'text-[#242522]'
                      : 'text-[#9C3B36]'
                  }`}
                >
                  {data.validation?.hardConflictCount ?? 0} Conflicts
                </span>
              </>
            ) : (
              <span>Loading academic catalog...</span>
            )}
          </div>

          {/* Zone 3: Quick Help Demo + Primary Generate Action */}
          <div className="flex items-center gap-2.5 shrink-0">
            <NeuButton
              variant="secondary"
              size="sm"
              onClick={() => openDemoGuide()}
            >
              <PlayCircle className="w-3.5 h-3.5 text-[#242522]" />
              <span className="hidden sm:inline">How to Use</span>
            </NeuButton>
            <NeuButton
              variant="primary"
              size="sm"
              disabled={!data || isGenerating}
              onClick={handleRunCollegeSolver}
            >
              <Cpu className="w-3.5 h-3.5 text-[#242522]" />
              <span>{isGenerating ? 'Optimizing...' : 'Generate Timetable'}</span>
            </NeuButton>
          </div>
        </header>

        {/* Main Workspace Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {activeLiveDemo && (
            <ActiveDemoBanner
              key={activeLiveDemo.id}
              demo={activeLiveDemo}
              onNextFeature={() => openDemoGuide(activeLiveDemo.id)}
              onDismiss={() => setActiveLiveDemo(null)}
            />
          )}

          {error && (
            <div className="mb-5">
              <NeuAlert
                tone="error"
                action={
                  <NeuButton variant="secondary" size="sm" onClick={() => void loadWorkspace()}>
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry</span>
                  </NeuButton>
                }
              >
                {error}
              </NeuAlert>
            </div>
          )}

          {loading && !data ? (
            <div className="space-y-5">
              <NeuSkeleton className="h-44" />
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <NeuSkeleton key={n} className="h-28" />
                ))}
              </div>
            </div>
          ) : data ? (
            <>
              {activePage === 'dashboard' && (
                <DashboardView
                  data={data}
                  onNavigate={setActivePage}
                  onOpenDemoGuide={openDemoGuide}
                  onRunCollegeSolver={handleRunCollegeSolver}
                  isGenerating={isGenerating}
                />
              )}

              {(activePage === 'timetable-management' || activePage === 'student-pdf-export') && (
                <TimetableManagementView
                  key={activePage}
                  initialTab={activePage === 'student-pdf-export' ? 'student-export' : 'manage'}
                  data={data}
                  onRefresh={loadWorkspace}
                  onSelectVersion={handleSelectVersion}
                  onNavigate={setActivePage}
                  onRunCollegeSolver={handleRunCollegeSolver}
                  isGenerating={isGenerating}
                  onOpenStudentPortal={(groupId) =>
                    setStudentPortalState({ active: true, groupId: groupId ?? null })
                  }
                />
              )}

              {(activePage === 'editor' ||
                activePage === 'weekly-timetable' ||
                activePage === 'department-timetable' ||
                activePage === 'faculty-timetable' ||
                activePage === 'room-timetable') && (
                <TimetableEditor
                  key={activePage}
                  data={data}
                  initialScope={
                    activePage === 'department-timetable'
                      ? 'DEPARTMENT'
                      : activePage === 'faculty-timetable'
                      ? 'FACULTY'
                      : activePage === 'room-timetable'
                      ? 'ROOM'
                      : activePage === 'editor'
                      ? 'ENTIRE_COLLEGE'
                      : 'GROUP'
                  }
                  onRefresh={loadWorkspace}
                  onSelectVersion={handleSelectVersion}
                />
              )}

              {activePage === 'copilot' && (
                <AiCopilotView
                  data={data}
                  onRefresh={loadWorkspace}
                  onOpenInEditor={async (versionId) => {
                    await handleSelectVersion(versionId);
                    setActivePage('editor');
                  }}
                />
              )}

              {(activePage === 'departments' ||
                activePage === 'programs' ||
                activePage === 'groups' ||
                activePage === 'subjects') && (
                <AcademicManagementView
                  section={activePage}
                  data={data}
                  onRefresh={loadWorkspace}
                />
              )}

              {(activePage === 'faculty-directory' ||
                activePage === 'faculty-availability' ||
                activePage === 'faculty-workload') && (
                <FacultyManagementView
                  section={activePage}
                  data={data}
                  onRefresh={loadWorkspace}
                />
              )}

              {(activePage === 'rooms' ||
                activePage === 'calendar' ||
                activePage === 'assignments') && (
                <ResourcesAndSetupView
                  section={activePage}
                  data={data}
                  onRefresh={loadWorkspace}
                />
              )}

              {activePage === 'monthly-timetable' && (
                <MonthlyCalendarView data={data} onRefresh={loadWorkspace} />
              )}

              {(activePage === 'versions' || activePage === 'conflicts') && (
                <VersionsAndConflictsView
                  mode={activePage}
                  data={data}
                  onRefresh={loadWorkspace}
                  onSelectVersion={async (vid) => {
                    await handleSelectVersion(vid);
                    setActivePage('editor');
                  }}
                />
              )}

              {activePage === 'excel-import' && (
                <ExcelImportView data={data} onRefresh={loadWorkspace} />
              )}

              {(activePage === 'reports' || activePage === 'settings') && (
                <ReportsExportsView
                  mode={activePage}
                  data={data}
                  onRefresh={loadWorkspace}
                />
              )}
            </>
          ) : null}
        </main>
      </div>

      <DemoGuideModal
        key={demoModalInitialId ?? 'default'}
        isOpen={demoModalOpen}
        initialDemoId={demoModalInitialId}
        onClose={() => setDemoModalOpen(false)}
        onLaunchDemo={handleLaunchDemo}
      />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <CampusGridWorkspace />
    </AuthProvider>
  );
}
