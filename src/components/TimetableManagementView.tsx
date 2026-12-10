import { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  Copy,
  Cpu,
  ExternalLink,
  FileDown,
  FileText,
  Grid3X3,
  Lock,
  Plus,
  Save,
  Send,
  Trash2,
  Unlock,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { exportStudentTimetablePdf, toStudentPdfDataset } from '../lib/pdfExport.ts';
import {
  BootstrapData,
  NavPageId,
  SessionPlacement,
  SessionType,
  ValidationReport,
} from '../types/campus.ts';
import {
  NeuAlert,
  NeuButton,
  NeuCard,
  NeuEmptyState,
  NeuPagination,
  NeuTabs,
} from './ui/NeuPrimitives.tsx';

interface TimetableManagementViewProps {
  initialTab: 'manage' | 'student-export';
  data: BootstrapData;
  onRefresh: () => Promise<void>;
  onSelectVersion: (versionId: string) => Promise<void>;
  onNavigate: (page: NavPageId) => void;
  onRunCollegeSolver: () => Promise<void>;
  isGenerating: boolean;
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

const LEDGER_PAGE_SIZE = 25;

export function TimetableManagementView({
  initialTab,
  data,
  onRefresh,
  onSelectVersion,
  onNavigate,
  onRunCollegeSolver,
  isGenerating,
  onOpenStudentPortal,
}: TimetableManagementViewProps) {
  const [activeTab, setActiveTab] = useState<'manage' | 'student-export'>(initialTab);
  const [filterSemester, setFilterSemester] = useState<string>('ALL');
  const [filterGroupId, setFilterGroupId] = useState<string>('ALL');
  const [filterDay, setFilterDay] = useState<string>('ALL');
  const [ledgerPage, setLedgerPage] = useState<number>(1);

  const [workingSessions, setWorkingSessions] = useState<SessionPlacement[]>(() =>
    data.sessions.map((s, i) => ({ ...s, id: s.id || `tm-${i}` }))
  );
  const [syncedKey, setSyncedKey] = useState(
    `${data.selectedVersion?.id ?? ''}:${data.sessions.length}`
  );
  const [hasUnsaved, setHasUnsaved] = useState(false);
  const [validation, setValidation] = useState<ValidationReport | null>(data.validation);
  const [statusMsg, setStatusMsg] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [newGroupId, setNewGroupId] = useState<string>(data.studentGroups[0]?.id ?? '');
  const [newSubjectId, setNewSubjectId] = useState<string>(data.subjects[0]?.id ?? '');
  const [newFacultyId, setNewFacultyId] = useState<string>(data.faculty[0]?.id ?? '');
  const [newRoomId, setNewRoomId] = useState<string>(data.rooms[0]?.id ?? '');
  const [newDay, setNewDay] = useState<number>(data.activeTerm.workingDays[0] ?? 1);
  const [newStartPeriod, setNewStartPeriod] = useState<number>(1);
  const [newDuration, setNewDuration] = useState<number>(1);
  const [newType, setNewType] = useState<SessionType>('THEORY');

  const [exportScope, setExportScope] = useState<
    'SINGLE_SECTION' | 'SEMESTER_3' | 'SEMESTER_5' | 'DEPARTMENT' | 'ALL_SECTIONS'
  >('SINGLE_SECTION');
  const [exportGroupId, setExportGroupId] = useState<string>(data.studentGroups[0]?.id ?? '');
  const [exportDeptId, setExportDeptId] = useState<string>(data.departments[0]?.id ?? '');
  const [pdfLayout, setPdfLayout] = useState<'SECTION_WEEKLY' | 'MASTER_NOTICEBOARD'>(
    'SECTION_WEEKLY'
  );
  const [institutionTitle, setInstitutionTitle] = useState(
    'Sagar Institute of Research & Technology, Bhopal · Dept. of AIML & Cyber Security'
  );
  const [effectiveDateLabel, setEffectiveDateLabel] = useState('w.e.f 16/11/2026');
  const [studentNotice, setStudentNotice] = useState(
    '75% attendance mandatory · Lab batches must report 5 minutes before scheduled practical periods.'
  );
  const [includeLegend, setIncludeLegend] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);

  const incomingKey = `${data.selectedVersion?.id ?? ''}:${data.sessions.length}`;
  if (incomingKey !== syncedKey && !hasUnsaved) {
    setSyncedKey(incomingKey);
    setWorkingSessions(data.sessions.map((s, i) => ({ ...s, id: s.id || `tm-${i}` })));
    setValidation(data.validation);
  }

  const deptMap = useMemo(
    () => new Map(data.departments.map((d) => [d.id, d])),
    [data.departments]
  );
  const groupMap = useMemo(
    () => new Map(data.studentGroups.map((g) => [g.id, g])),
    [data.studentGroups]
  );
  const subjMap = useMemo(() => new Map(data.subjects.map((s) => [s.id, s])), [data.subjects]);
  const facMap = useMemo(() => new Map(data.faculty.map((f) => [f.id, f])), [data.faculty]);
  const roomMap = useMemo(() => new Map(data.rooms.map((r) => [r.id, r])), [data.rooms]);
  const slotMap = useMemo(
    () => new Map(data.timeSlots.map((t) => [t.periodNumber, t])),
    [data.timeSlots]
  );

  const teachingSlots = useMemo(
    () => data.timeSlots.filter((t) => !t.isBreak),
    [data.timeSlots]
  );

  const semesterFilteredGroups = useMemo(() => {
    if (filterSemester === 'ALL') return data.studentGroups;
    return data.studentGroups.filter((g) => String(g.semester) === filterSemester);
  }, [data.studentGroups, filterSemester]);

  const filteredSessions = useMemo(() => {
    return workingSessions
      .filter((s) =>
        filterSemester === 'ALL'
          ? true
          : String(groupMap.get(s.studentGroupId)?.semester ?? '') === filterSemester
      )
      .filter((s) => (filterGroupId === 'ALL' ? true : s.studentGroupId === filterGroupId))
      .filter((s) => (filterDay === 'ALL' ? true : s.dayOfWeek === Number(filterDay)))
      .sort(
        (a, b) =>
          a.dayOfWeek - b.dayOfWeek ||
          a.startPeriod - b.startPeriod ||
          (groupMap.get(a.studentGroupId)?.name ?? '').localeCompare(
            groupMap.get(b.studentGroupId)?.name ?? ''
          )
      );
  }, [workingSessions, filterSemester, filterGroupId, filterDay, groupMap]);

  const totalLedgerPages = Math.max(1, Math.ceil(filteredSessions.length / LEDGER_PAGE_SIZE));
  const safeLedgerPage = Math.min(ledgerPage, totalLedgerPages);
  const pagedSessions = useMemo(() => {
    const start = (safeLedgerPage - 1) * LEDGER_PAGE_SIZE;
    return filteredSessions.slice(start, start + LEDGER_PAGE_SIZE);
  }, [filteredSessions, safeLedgerPage]);

  const validateCandidate = async (candidate: SessionPlacement[]) => {
    if (!data.selectedVersion) return;
    try {
      const res = await apiFetch<{ validation: ValidationReport }>(
        `/timetables/${data.selectedVersion.id}/validate`,
        {
          method: 'POST',
          body: JSON.stringify({ sessions: candidate }),
        }
      );
      setValidation(res.validation);
    } catch {
      // ignore transient validation network issues
    }
  };

  const applyEdit = (next: SessionPlacement[], msg: string) => {
    setWorkingSessions(next);
    setHasUnsaved(true);
    setStatusMsg({ type: 'info', text: msg });
    void validateCandidate(next);
  };

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupId || !newSubjectId || !newFacultyId || !newRoomId) return;
    const newSession: SessionPlacement = {
      id: `new-${Date.now()}`,
      studentGroupId: newGroupId,
      subjectId: newSubjectId,
      facultyId: newFacultyId,
      roomId: newRoomId,
      dayOfWeek: newDay,
      startPeriod: newStartPeriod,
      duration: newDuration,
      sessionType: newType,
      isLocked: false,
      lockScope: null,
    };
    applyEdit(
      [...workingSessions, newSession],
      `Added ${subjMap.get(newSubjectId)?.code ?? 'session'} for ${groupMap.get(newGroupId)?.name ?? ''}`
    );
  };

  const handleSaveChanges = async () => {
    if (!data.selectedVersion) return;
    setIsSaving(true);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{
        version: { id: string; versionNumber: number };
        validation: ValidationReport;
      }>(`/timetables/${data.selectedVersion.id}/commit-draft`, {
        method: 'POST',
        body: JSON.stringify({
          sessions: workingSessions,
          changeDescription: 'Updated timetable from Timetable Management Hub',
        }),
      });
      setHasUnsaved(false);
      setValidation(res.validation);
      await onRefresh();
      await onSelectVersion(res.version.id);
      setStatusMsg({
        type: 'success',
        text: `Saved validated schedule as v${res.version.versionNumber}.`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save due to hard conflicts.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!data.selectedVersion) return;
    if (hasUnsaved) {
      setStatusMsg({
        type: 'error',
        text: 'Please save or discard pending edits before publishing to students.',
      });
      return;
    }
    try {
      await apiFetch(`/timetables/${data.selectedVersion.id}/publish`, { method: 'POST' });
      await onRefresh();
      setStatusMsg({
        type: 'success',
        text: `v${data.selectedVersion.versionNumber} is now PUBLISHED and live on the Student Portal & PDF Exporter.`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Publish failed.',
      });
    }
  };

  const previewGroupId =
    exportScope === 'SINGLE_SECTION'
      ? exportGroupId
      : exportScope === 'SEMESTER_3'
      ? data.studentGroups.find((g) => g.semester === 3)?.id ?? exportGroupId
      : exportScope === 'SEMESTER_5'
      ? data.studentGroups.find((g) => g.semester === 5)?.id ?? exportGroupId
      : exportScope === 'DEPARTMENT'
      ? data.studentGroups.find((g) => g.departmentId === exportDeptId)?.id ?? exportGroupId
      : data.studentGroups[0]?.id ?? '';

  const previewGroup = groupMap.get(previewGroupId);
  const workingDays =
    data.activeTerm.workingDays.length > 0 ? data.activeTerm.workingDays : [1, 2, 3, 4, 5];

  const resolvedExportGroupIds = useMemo(() => {
    if (exportScope === 'SINGLE_SECTION') {
      return exportGroupId ? [exportGroupId] : [];
    }
    if (exportScope === 'SEMESTER_3') {
      return data.studentGroups.filter((g) => g.semester === 3).map((g) => g.id);
    }
    if (exportScope === 'SEMESTER_5') {
      return data.studentGroups.filter((g) => g.semester === 5).map((g) => g.id);
    }
    if (exportScope === 'DEPARTMENT') {
      return data.studentGroups
        .filter((g) => g.departmentId === exportDeptId)
        .map((g) => g.id);
    }
    return data.studentGroups.map((g) => g.id);
  }, [exportScope, exportGroupId, exportDeptId, data.studentGroups]);

  const handleExportStudentPdf = (overrideAll = false) => {
    const dataset = toStudentPdfDataset({
      ...data,
      sessions: workingSessions,
    });
    const targetIds = overrideAll ? data.studentGroups.map((g) => g.id) : resolvedExportGroupIds;
    exportStudentTimetablePdf(dataset, {
      groupIds: targetIds,
      institutionTitle,
      effectiveDateLabel,
      studentNotice,
      includeLegend,
      layoutMode: pdfLayout,
    });
  };

  const handleCopyStudentLink = async () => {
    const url = new URL(window.location.href);
    url.search = '';
    url.searchParams.set('student', '1');
    if (previewGroupId) url.searchParams.set('group', previewGroupId);
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      setStatusMsg({ type: 'info', text: `Student Portal URL: ${url.toString()}` });
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Workspace Header & Mode Tabs */}
      <NeuCard className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-[#242522]">
            Timetable Management & Direct Student PDF Export
          </h1>
          <p className="text-xs text-[#777872] mt-1 tabular-nums">
            {data.activeTerm.name} · v{data.selectedVersion?.versionNumber ?? 1}{' '}
            {data.selectedVersion?.status ?? 'DRAFT'} · {workingSessions.length} active sessions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <NeuTabs
            variant="pill"
            value={activeTab}
            onChange={setActiveTab}
            items={[
              {
                id: 'manage',
                label: 'Timetable Management',
                icon: <Grid3X3 className="w-3.5 h-3.5" />,
              },
              {
                id: 'student-export',
                label: 'Student PDF Exporter',
                icon: <FileDown className="w-3.5 h-3.5" />,
              },
            ]}
          />

          <NeuButton variant="secondary" onClick={() => onNavigate('editor')}>
            Full Drag & Drop Editor
          </NeuButton>
        </div>
      </NeuCard>

      {/* Status / Conflict Banner */}
      {(statusMsg || (validation && !validation.isValid)) && (
        <NeuAlert
          tone={
            validation && !validation.isValid
              ? 'error'
              : statusMsg?.type === 'error'
              ? 'error'
              : statusMsg?.type === 'success'
              ? 'success'
              : 'info'
          }
          onDismiss={
            !hasUnsaved && !(validation && !validation.isValid)
              ? () => setStatusMsg(null)
              : undefined
          }
          action={
            hasUnsaved ? (
              <div className="flex items-center gap-2">
                <NeuButton
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setWorkingSessions(data.sessions);
                    setHasUnsaved(false);
                    setValidation(data.validation);
                    setStatusMsg(null);
                  }}
                >
                  Discard
                </NeuButton>
                <NeuButton
                  size="sm"
                  variant="primary"
                  disabled={isSaving || (validation !== null && !validation.isValid)}
                  onClick={handleSaveChanges}
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
                </NeuButton>
              </div>
            ) : undefined
          }
        >
          {validation && !validation.isValid
            ? `${validation.hardConflictCount} hard constraint conflict(s): ${validation.conflicts[0]?.message ?? ''}`
            : statusMsg?.text}
        </NeuAlert>
      )}

      {activeTab === 'manage' && (
        <div className="space-y-6">
          {/* Version Control & Publish Strip */}
          <NeuCard padding="sm" className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span className="font-semibold text-[#242522]">Active Version:</span>
              <select
                value={data.selectedVersion?.id ?? ''}
                disabled={hasUnsaved}
                onChange={(e) => void onSelectVersion(e.target.value)}
                className="neu-input px-3 py-1.5 text-xs text-[#242522] disabled:opacity-50"
              >
                {data.timetableVersions.map((v) => (
                  <option key={v.id} value={v.id}>
                    v{v.versionNumber} · {v.status} · {v.label}
                  </option>
                ))}
              </select>
              <span className="font-mono tabular-nums text-[#777872] pl-1">
                Score {data.score?.totalScore ?? 0}/100
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <NeuButton
                variant="secondary"
                disabled={isGenerating}
                onClick={() => void onRunCollegeSolver()}
              >
                <Cpu className="w-3.5 h-3.5" />
                <span>{isGenerating ? 'Optimizing...' : 'Auto-Generate College'}</span>
              </NeuButton>

              <NeuButton
                variant="primary"
                disabled={data.selectedVersion?.status === 'PUBLISHED'}
                onClick={handlePublish}
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {data.selectedVersion?.status === 'PUBLISHED'
                    ? 'Published to Students'
                    : 'Publish to Students'}
                </span>
              </NeuButton>

              <NeuButton variant="secondary" onClick={() => setActiveTab('student-export')}>
                <FileText className="w-3.5 h-3.5" />
                <span>Export Student PDF</span>
              </NeuButton>
            </div>
          </NeuCard>

          {/* Quick-Add Class Session Form */}
          <NeuCard>
            <form onSubmit={handleQuickAdd} className="space-y-3">
              <h2 className="text-sm font-bold text-[#242522]">Quick-Add Timetable Session</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-xs">
                <select
                  value={newGroupId}
                  onChange={(e) => setNewGroupId(e.target.value)}
                  className="neu-input px-2.5 py-2 text-xs text-[#242522]"
                >
                  {data.studentGroups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>

                <select
                  value={newSubjectId}
                  onChange={(e) => setNewSubjectId(e.target.value)}
                  className="neu-input px-2.5 py-2 text-xs text-[#242522]"
                >
                  {data.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>

                <select
                  value={newFacultyId}
                  onChange={(e) => setNewFacultyId(e.target.value)}
                  className="neu-input px-2.5 py-2 text-xs text-[#242522]"
                >
                  {data.faculty.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>

                <select
                  value={newRoomId}
                  onChange={(e) => setNewRoomId(e.target.value)}
                  className="neu-input px-2.5 py-2 text-xs text-[#242522]"
                >
                  {data.rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code}
                    </option>
                  ))}
                </select>

                <select
                  value={newDay}
                  onChange={(e) => setNewDay(Number(e.target.value))}
                  className="neu-input px-2.5 py-2 text-xs text-[#242522]"
                >
                  {workingDays.map((d) => (
                    <option key={d} value={d}>
                      {DAY_NAMES[d]}
                    </option>
                  ))}
                </select>

                <select
                  value={newStartPeriod}
                  onChange={(e) => setNewStartPeriod(Number(e.target.value))}
                  className="neu-input px-2.5 py-2 text-xs text-[#242522]"
                >
                  {teachingSlots.map((slot) => (
                    <option key={slot.id} value={slot.periodNumber}>
                      {slot.label} ({slot.startTime})
                    </option>
                  ))}
                </select>

                <select
                  value={`${newType}:${newDuration}`}
                  onChange={(e) => {
                    const [t, d] = e.target.value.split(':');
                    setNewType(t as SessionType);
                    setNewDuration(Number(d));
                  }}
                  className="neu-input px-2.5 py-2 text-xs text-[#242522]"
                >
                  <option value="THEORY:1">Theory (1p)</option>
                  <option value="PRACTICAL:2">Practical Lab (2p)</option>
                  <option value="SEMINAR:1">Seminar (1p)</option>
                </select>

                <NeuButton type="submit" variant="primary">
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Slot</span>
                </NeuButton>
              </div>
            </form>
          </NeuCard>

          {/* Filter & Master Session Management Table */}
          <NeuCard padding="none" className="overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E0D8] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#242522] tabular-nums">
                  Scheduled Sessions Ledger ({filteredSessions.length})
                </h2>
                <p className="text-[11px] text-[#777872] mt-0.5">
                  Inline edit day, period, instructor, or room — conflicts are checked automatically.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={filterSemester}
                  onChange={(e) => {
                    setFilterSemester(e.target.value);
                    setFilterGroupId('ALL');
                    setLedgerPage(1);
                  }}
                  className="neu-input px-3 py-1.5 text-xs text-[#242522]"
                >
                  <option value="ALL">All Semesters (3rd & 5th)</option>
                  <option value="3">3rd Sem Only</option>
                  <option value="5">5th Sem Only</option>
                </select>
                <select
                  value={filterGroupId}
                  onChange={(e) => {
                    setFilterGroupId(e.target.value);
                    setLedgerPage(1);
                  }}
                  className="neu-input px-3 py-1.5 text-xs text-[#242522]"
                >
                  <option value="ALL">All Sections ({semesterFilteredGroups.length})</option>
                  {semesterFilteredGroups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
                <select
                  value={filterDay}
                  onChange={(e) => {
                    setFilterDay(e.target.value);
                    setLedgerPage(1);
                  }}
                  className="neu-input px-3 py-1.5 text-xs text-[#242522]"
                >
                  <option value="ALL">All Days</option>
                  {workingDays.map((d) => (
                    <option key={d} value={String(d)}>
                      {DAY_NAMES[d]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {filteredSessions.length === 0 ? (
              <NeuEmptyState
                icon={<Calendar className="w-5 h-5" />}
                title="No matching timetable sessions"
                description="Try clearing your semester, section, or day filter, or add a new class session above."
                action={
                  <NeuButton
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setFilterSemester('ALL');
                      setFilterGroupId('ALL');
                      setFilterDay('ALL');
                    }}
                  >
                    Reset Filters
                  </NeuButton>
                }
              />
            ) : (
              <>
                <div className="overflow-x-auto max-h-[540px]">
                  <table className="w-full text-left text-xs">
                    <thead className="neu-table-head sticky top-0 z-10">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Day</th>
                        <th className="px-4 py-3 font-semibold">Period & Time</th>
                        <th className="px-4 py-3 font-semibold">Section</th>
                        <th className="px-4 py-3 font-semibold">Subject</th>
                        <th className="px-4 py-3 font-semibold">Faculty</th>
                        <th className="px-4 py-3 font-semibold">Room / Lab</th>
                        <th className="px-4 py-3 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E0D8]">
                      {pagedSessions.map((s) => {
                        const grp = groupMap.get(s.studentGroupId);
                        const sub = subjMap.get(s.subjectId);
                        const startSlot = slotMap.get(s.startPeriod);
                        const endSlot = slotMap.get(s.startPeriod + s.duration - 1);
                        return (
                          <tr
                            key={s.id}
                            className="hover:bg-[#ECEAE3]/45 transition-colors"
                          >
                            <td className="px-4 py-2.5 font-medium text-[#242522]">
                              <select
                                disabled={s.isLocked}
                                value={s.dayOfWeek}
                                onChange={(e) => {
                                  const d = Number(e.target.value);
                                  applyEdit(
                                    workingSessions.map((x) =>
                                      x.id === s.id ? { ...x, dayOfWeek: d } : x
                                    ),
                                    `Moved ${sub?.code ?? 'session'} to ${DAY_NAMES[d]}`
                                  );
                                }}
                                className="neu-input px-2.5 py-1 text-xs text-[#242522] disabled:opacity-50"
                              >
                                {workingDays.map((d) => (
                                  <option key={d} value={d}>
                                    {DAY_NAMES[d]}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-4 py-2.5 font-mono tabular-nums text-[#242522]">
                              <div className="flex items-center gap-2">
                                <select
                                  disabled={s.isLocked}
                                  value={s.startPeriod}
                                  onChange={(e) => {
                                    const p = Number(e.target.value);
                                    applyEdit(
                                      workingSessions.map((x) =>
                                        x.id === s.id ? { ...x, startPeriod: p } : x
                                      ),
                                      `Updated start period for ${sub?.code ?? 'session'}`
                                    );
                                  }}
                                  className="neu-input px-2.5 py-1 text-xs text-[#242522] disabled:opacity-50"
                                >
                                  {teachingSlots.map((slot) => (
                                    <option key={slot.id} value={slot.periodNumber}>
                                      {slot.label}
                                    </option>
                                  ))}
                                </select>
                                <span className="text-[11px] text-[#777872] whitespace-nowrap">
                                  {startSlot?.startTime}–{endSlot?.endTime}
                                  {s.duration > 1 ? ` (${s.duration}p)` : ''}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-2.5 font-semibold text-[#242522] whitespace-nowrap">
                              {grp?.name}
                            </td>
                            <td className="px-4 py-2.5">
                              <div className="font-semibold text-[#242522]">{sub?.code}</div>
                              <div className="text-[11px] text-[#777872]">{sub?.name}</div>
                            </td>
                            <td className="px-4 py-2.5">
                              <select
                                disabled={s.isLocked}
                                value={s.facultyId}
                                onChange={(e) => {
                                  const fid = e.target.value;
                                  applyEdit(
                                    workingSessions.map((x) =>
                                      x.id === s.id ? { ...x, facultyId: fid } : x
                                    ),
                                    `Reassigned faculty to ${facMap.get(fid)?.name ?? ''}`
                                  );
                                }}
                                className="neu-input px-2.5 py-1 text-xs text-[#242522] disabled:opacity-50 max-w-[180px]"
                              >
                                {data.faculty.map((f) => (
                                  <option key={f.id} value={f.id}>
                                    {f.name}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-4 py-2.5">
                              <select
                                disabled={s.isLocked}
                                value={s.roomId}
                                onChange={(e) => {
                                  const rid = e.target.value;
                                  applyEdit(
                                    workingSessions.map((x) =>
                                      x.id === s.id ? { ...x, roomId: rid } : x
                                    ),
                                    `Changed room to ${roomMap.get(rid)?.code ?? ''}`
                                  );
                                }}
                                className="neu-input px-2.5 py-1 text-xs font-mono text-[#242522] disabled:opacity-50"
                              >
                                {data.rooms.map((r) => (
                                  <option key={r.id} value={r.id}>
                                    {r.code}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-4 py-2.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  title={s.isLocked ? 'Unlock session' : 'Lock session'}
                                  onClick={() =>
                                    applyEdit(
                                      workingSessions.map((x) =>
                                        x.id === s.id
                                          ? {
                                              ...x,
                                              isLocked: !x.isLocked,
                                              lockScope: !x.isLocked ? 'SESSION' : null,
                                            }
                                          : x
                                      ),
                                      `${s.isLocked ? 'Unlocked' : 'Locked'} ${sub?.code ?? 'session'}`
                                    )
                                  }
                                  className={`p-1.5 rounded-[10px] transition-colors cursor-pointer ${
                                    s.isLocked
                                      ? 'bg-[#9BECCE] text-[#242522]'
                                      : 'text-[#777872] hover:bg-[#ECEAE3] hover:text-[#242522]'
                                  }`}
                                >
                                  {s.isLocked ? (
                                    <Lock className="w-3.5 h-3.5" />
                                  ) : (
                                    <Unlock className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  disabled={s.isLocked}
                                  title="Delete session"
                                  onClick={() =>
                                    applyEdit(
                                      workingSessions.filter((x) => x.id !== s.id),
                                      `Removed ${sub?.code ?? 'session'} from ${grp?.name ?? ''}`
                                    )
                                  }
                                  className="p-1.5 rounded-[10px] text-[#777872] hover:bg-[#E99A96]/40 hover:text-[#242522] disabled:opacity-30 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <NeuPagination
                  page={safeLedgerPage}
                  totalPages={totalLedgerPages}
                  onPageChange={setLedgerPage}
                />
              </>
            )}
          </NeuCard>
        </div>
      )}

      {activeTab === 'student-export' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* Export Configuration & Direct Student Share Controls */}
          <NeuCard className="space-y-4">
            <div>
              <h2 className="text-sm font-bold text-[#242522]">
                Direct Student PDF Export Settings
              </h2>
              <p className="text-xs text-[#777872] mt-1">
                Generate print-ready class timetables for students or share the live student portal.
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#242522] mb-1.5">
                  Target Audience
                </label>
                <select
                  value={exportScope}
                  onChange={(e) =>
                    setExportScope(
                      e.target.value as
                        | 'SINGLE_SECTION'
                        | 'SEMESTER_3'
                        | 'SEMESTER_5'
                        | 'DEPARTMENT'
                        | 'ALL_SECTIONS'
                    )
                  }
                  className="w-full neu-input px-3 py-2 text-xs text-[#242522]"
                >
                  <option value="SINGLE_SECTION">Single Student Section / Batch</option>
                  <option value="SEMESTER_3">3rd Semester Pack (All 3rd Sem Sections)</option>
                  <option value="SEMESTER_5">5th Semester Pack (All 5th Sem Sections)</option>
                  <option value="DEPARTMENT">Entire Department (Multi-Page PDF)</option>
                  <option value="ALL_SECTIONS">All 3rd & 5th Sem Sections (Combined Pack)</option>
                </select>
              </div>

              {exportScope === 'SINGLE_SECTION' && (
                <div>
                  <label className="block font-semibold text-[#242522] mb-1.5">
                    Student Section
                  </label>
                  <select
                    value={exportGroupId}
                    onChange={(e) => setExportGroupId(e.target.value)}
                    className="w-full neu-input px-3 py-2 text-xs text-[#242522]"
                  >
                    {data.studentGroups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} ({deptMap.get(g.departmentId)?.code} · Sem {g.semester})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {exportScope === 'DEPARTMENT' && (
                <div>
                  <label className="block font-semibold text-[#242522] mb-1.5">Department</label>
                  <select
                    value={exportDeptId}
                    onChange={(e) => setExportDeptId(e.target.value)}
                    className="w-full neu-input px-3 py-2 text-xs text-[#242522]"
                  >
                    {data.departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold text-[#242522] mb-1.5">
                  PDF Layout Mode
                </label>
                <select
                  value={pdfLayout}
                  onChange={(e) =>
                    setPdfLayout(e.target.value as 'SECTION_WEEKLY' | 'MASTER_NOTICEBOARD')
                  }
                  className="w-full neu-input px-3 py-2 text-xs text-[#242522]"
                >
                  <option value="SECTION_WEEKLY">
                    Section Weekly Handout (1 Page per Section + Legend)
                  </option>
                  <option value="MASTER_NOTICEBOARD">
                    Master Noticeboard Sheet (All Sections Side-by-Side)
                  </option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#242522] mb-1.5">
                  Institution Header
                </label>
                <input
                  type="text"
                  value={institutionTitle}
                  onChange={(e) => setInstitutionTitle(e.target.value)}
                  className="w-full neu-input px-3 py-2 text-xs text-[#242522]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#242522] mb-1.5">
                  Effective Date Label
                </label>
                <input
                  type="text"
                  value={effectiveDateLabel}
                  onChange={(e) => setEffectiveDateLabel(e.target.value)}
                  className="w-full neu-input px-3 py-2 text-xs text-[#242522]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#242522] mb-1.5">
                  Student Footer Notice
                </label>
                <textarea
                  rows={2}
                  value={studentNotice}
                  onChange={(e) => setStudentNotice(e.target.value)}
                  className="w-full neu-input px-3 py-2 text-xs text-[#242522]"
                />
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={includeLegend}
                  onChange={(e) => setIncludeLegend(e.target.checked)}
                  className="accent-[#80DDB9] w-4 h-4 rounded"
                />
                <span className="text-[#242522] font-medium">
                  Include Subject & Faculty Legend on Student PDF
                </span>
              </label>
            </div>

            <div className="pt-2 space-y-2.5">
              <NeuButton
                variant="primary"
                size="lg"
                className="w-full"
                onClick={() => handleExportStudentPdf(false)}
              >
                <FileDown className="w-4 h-4" />
                <span>Download Student PDF</span>
              </NeuButton>

              <NeuButton
                variant="secondary"
                className="w-full"
                onClick={() => handleExportStudentPdf(true)}
              >
                <FileText className="w-4 h-4" />
                <span>Export All {data.studentGroups.length} Sections Combined Pack</span>
              </NeuButton>
            </div>

            {/* Direct Student Portal Sharing */}
            <div className="pt-4 border-t border-[#E2E0D8] space-y-2.5">
              <div className="text-xs font-bold text-[#242522]">
                Direct Student Self-Service Portal
              </div>
              <p className="text-[11px] text-[#777872] leading-relaxed">
                Students can open this read-only link to view the published timetable and download
                their section PDF directly without signing in.
              </p>
              <div className="flex items-center gap-2">
                <NeuButton
                  variant="secondary"
                  className="flex-1"
                  onClick={() => void handleCopyStudentLink()}
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Link Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Student Link</span>
                    </>
                  )}
                </NeuButton>
                <NeuButton variant="primary" onClick={() => onOpenStudentPortal(previewGroupId)}>
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open View</span>
                </NeuButton>
              </div>
            </div>
          </NeuCard>

          {/* Live Student Handout Preview */}
          <NeuCard padding="none" className="xl:col-span-2 overflow-hidden flex flex-col">
            <div className="bg-[#ECEAE3] border-b border-[#E2E0D8] px-5 py-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-[#242522]">{institutionTitle}</div>
                <div className="text-xs text-[#777872] mt-0.5">
                  Student Handout Preview · Section: {previewGroup?.name ?? 'All'} ·{' '}
                  {effectiveDateLabel}
                </div>
              </div>
              <span className="px-3 py-1 rounded-full bg-[#9BECCE] text-[#242522] text-[11px] font-mono font-semibold tabular-nums">
                v{data.selectedVersion?.versionNumber ?? 1} ·{' '}
                {data.selectedVersion?.status ?? 'PUBLISHED'}
              </span>
            </div>

            <div className="p-5 overflow-x-auto flex-1">
              <table className="w-full border-collapse text-xs min-w-[700px] border border-[#E2E0D8] rounded-[14px] overflow-hidden">
                <thead>
                  <tr className="neu-table-head">
                    <th className="px-3 py-2.5 text-left font-semibold border-r border-[#E2E0D8] w-32">
                      Period / Time
                    </th>
                    {workingDays.map((d) => (
                      <th
                        key={d}
                        className="px-3 py-2.5 text-center font-semibold border-r border-[#E2E0D8] last:border-r-0"
                      >
                        {DAY_NAMES[d]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.timeSlots.map((slot) => {
                    if (slot.isBreak) {
                      return (
                        <tr
                          key={slot.id}
                          className="bg-[#F3D98B]/35 border-b border-[#E2E0D8] text-[#242522]"
                        >
                          <td className="px-3 py-2 font-semibold border-r border-[#E2E0D8] font-mono tabular-nums">
                            {slot.label} ({slot.startTime}–{slot.endTime})
                          </td>
                          <td
                            colSpan={workingDays.length}
                            className="px-3 py-2 text-center font-bold tracking-wide"
                          >
                            LUNCH BREAK
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={slot.id} className="border-b border-[#E2E0D8] last:border-b-0">
                        <td className="px-3 py-2.5 bg-[#ECEAE3]/50 border-r border-[#E2E0D8]">
                          <div className="font-semibold text-[#242522]">{slot.label}</div>
                          <div className="font-mono tabular-nums text-[11px] text-[#777872]">
                            {slot.startTime}–{slot.endTime}
                          </div>
                        </td>
                        {workingDays.map((d) => {
                          const hit = workingSessions.find(
                            (s) =>
                              s.studentGroupId === previewGroupId &&
                              s.dayOfWeek === d &&
                              slot.periodNumber >= s.startPeriod &&
                              slot.periodNumber < s.startPeriod + s.duration
                          );
                          if (!hit) {
                            return (
                              <td
                                key={`${d}-${slot.periodNumber}`}
                                className="px-2 py-2.5 text-center text-[#777872] border-r border-[#E2E0D8] last:border-r-0 bg-[#F8F7F2]"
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
                              className={`px-2.5 py-2 border-r border-[#E2E0D8] last:border-r-0 align-top ${
                                isLab ? 'bg-[#A5E5CF]/35' : 'bg-[#F8F7F2]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1 font-semibold text-[#242522]">
                                <span>{sub?.code}</span>
                                <span className="font-mono text-[10px] text-[#777872]">
                                  {rm?.code}
                                </span>
                              </div>
                              <div className="text-[11px] text-[#777872] truncate mt-0.5">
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

              <div className="mt-4 px-4 py-2.5 rounded-[14px] neu-inset text-[11px] text-[#777872]">
                <span className="font-semibold text-[#242522]">Student Notice:</span> {studentNotice}
              </div>
            </div>
          </NeuCard>
        </div>
      )}
    </div>
  );
}
