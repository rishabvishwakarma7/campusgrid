import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ClipboardCopy,
  ClipboardPaste,
  CopyPlus,
  Lock,
  Plus,
  Redo2,
  Save,
  Search,
  Trash2,
  Undo2,
  Unlock,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import {
  BootstrapData,
  LockScope,
  SessionPlacement,
  SessionType,
  ValidationReport,
} from '../types/campus.ts';
import {
  NeuAlert,
  NeuButton,
  NeuCard,
  NeuChip,
  NeuInput,
  NeuTabs,
} from './ui/NeuPrimitives.tsx';

export type EditorViewScope =
  | 'ENTIRE_COLLEGE'
  | 'DEPARTMENT'
  | 'PROGRAM'
  | 'SEMESTER'
  | 'GROUP'
  | 'FACULTY'
  | 'ROOM';

interface TimetableEditorProps {
  data: BootstrapData;
  initialScope?: EditorViewScope;
  onRefresh: () => Promise<void>;
  onSelectVersion: (versionId: string) => Promise<void>;
}

const DAY_NAMES: Record<number, string> = {
  1: 'Monday',
  2: 'Tuesday',
  3: 'Wednesday',
  4: 'Thursday',
  5: 'Friday',
  6: 'Saturday',
};

export function TimetableEditor({
  data,
  initialScope = 'GROUP',
  onRefresh,
  onSelectVersion,
}: TimetableEditorProps) {
  const [scope, setScope] = useState<EditorViewScope>(initialScope);
  const [selectedDeptId, setSelectedDeptId] = useState<string>(data.departments[0]?.id ?? '');
  const [selectedProgramId, setSelectedProgramId] = useState<string>(data.programs[0]?.id ?? '');
  const availableSemesters = useMemo(
    () =>
      Array.from(new Set(data.studentGroups.map((g) => g.semester))).sort((a, b) => a - b),
    [data.studentGroups]
  );
  const [selectedSemester, setSelectedSemester] = useState<number>(
    availableSemesters.includes(5) ? 5 : availableSemesters[0] ?? 5
  );
  const [selectedGroupId, setSelectedGroupId] = useState<string>(data.studentGroups[0]?.id ?? '');
  const [selectedFacultyId, setSelectedFacultyId] = useState<string>(data.faculty[0]?.id ?? '');
  const [selectedRoomId, setSelectedRoomId] = useState<string>(data.rooms[0]?.id ?? '');

  const [workingSessions, setWorkingSessions] = useState<SessionPlacement[]>(() =>
    data.sessions.map((s, idx) => ({ ...s, id: s.id || `local-${idx}` }))
  );
  const [undoStack, setUndoStack] = useState<SessionPlacement[][]>([]);
  const [redoStack, setRedoStack] = useState<SessionPlacement[][]>([]);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [swapMode, setSwapMode] = useState(false);
  const [clipboard, setClipboard] = useState<SessionPlacement[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [compactZoom, setCompactZoom] = useState(false);

  const [draggedId, setDraggedId] = useState<string | null>(null);

  const [liveValidation, setLiveValidation] = useState<ValidationReport | null>(data.validation);
  const [isValidating, setIsValidating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const [bulkMoveDay, setBulkMoveDay] = useState<number>(2);
  const [bulkFacultyId, setBulkFacultyId] = useState<string>(data.faculty[0]?.id ?? '');
  const [bulkRoomId, setBulkRoomId] = useState<string>(data.rooms[0]?.id ?? '');
  const [duplicateTargetDay, setDuplicateTargetDay] = useState<number>(
    data.activeTerm.workingDays[data.activeTerm.workingDays.length - 1] ?? 5
  );
  const [duplicateSourceDay, setDuplicateSourceDay] = useState<number>(1);

  const [editingSession, setEditingSession] = useState<{
    isNew: boolean;
    session: SessionPlacement;
  } | null>(null);

  const activeVersionId = data.selectedVersion?.id ?? '';
  const [syncedVersionKey, setSyncedVersionKey] = useState(
    `${activeVersionId}:${data.sessions.length}`
  );
  const incomingKey = `${activeVersionId}:${data.sessions.length}`;
  if (incomingKey !== syncedVersionKey && !hasUnsavedChanges) {
    setSyncedVersionKey(incomingKey);
    setWorkingSessions(data.sessions.map((s, idx) => ({ ...s, id: s.id || `local-${idx}` })));
    setLiveValidation(data.validation);
    setUndoStack([]);
    setRedoStack([]);
    setSelectedIds([]);
  }

  const groupMap = useMemo(
    () => new Map(data.studentGroups.map((g) => [g.id, g])),
    [data.studentGroups]
  );
  const subjectMap = useMemo(() => new Map(data.subjects.map((s) => [s.id, s])), [data.subjects]);
  const facultyMap = useMemo(() => new Map(data.faculty.map((f) => [f.id, f])), [data.faculty]);
  const roomMap = useMemo(() => new Map(data.rooms.map((r) => [r.id, r])), [data.rooms]);

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return workingSessions.filter((s) => {
      const grp = groupMap.get(s.studentGroupId);
      const sub = subjectMap.get(s.subjectId);
      const fac = facultyMap.get(s.facultyId);
      const rm = roomMap.get(s.roomId);

      if (scope === 'DEPARTMENT' && grp?.departmentId !== selectedDeptId) return false;
      if (scope === 'PROGRAM' && grp?.programId !== selectedProgramId) return false;
      if (scope === 'SEMESTER' && grp?.semester !== selectedSemester) return false;
      if (scope === 'GROUP' && s.studentGroupId !== selectedGroupId) return false;
      if (scope === 'FACULTY' && s.facultyId !== selectedFacultyId) return false;
      if (scope === 'ROOM' && s.roomId !== selectedRoomId) return false;

      if (q) {
        const hay = `${grp?.name ?? ''} ${sub?.code ?? ''} ${sub?.name ?? ''} ${fac?.name ?? ''} ${rm?.code ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    workingSessions,
    scope,
    selectedDeptId,
    selectedProgramId,
    selectedSemester,
    selectedGroupId,
    selectedFacultyId,
    selectedRoomId,
    searchQuery,
    groupMap,
    subjectMap,
    facultyMap,
    roomMap,
  ]);

  const validateProposed = async (candidate: SessionPlacement[]) => {
    if (!data.selectedVersion) return;
    setIsValidating(true);
    try {
      const res = await apiFetch<{ validation: ValidationReport }>(
        `/timetables/${data.selectedVersion.id}/validate`,
        {
          method: 'POST',
          body: JSON.stringify({ sessions: candidate }),
        }
      );
      setLiveValidation(res.validation);
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Validation failed.',
      });
    } finally {
      setIsValidating(false);
    }
  };

  const applyMutation = (nextSessions: SessionPlacement[], description: string) => {
    setUndoStack((prev) => [...prev.slice(-24), workingSessions]);
    setRedoStack([]);
    setWorkingSessions(nextSessions);
    setHasUnsavedChanges(true);
    setStatusBanner({ type: 'info', text: `Proposed change: ${description}` });
    void validateProposed(nextSessions);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, workingSessions]);
    setUndoStack((u) => u.slice(0, -1));
    setWorkingSessions(prev);
    setHasUnsavedChanges(true);
    void validateProposed(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, workingSessions]);
    setRedoStack((r) => r.slice(0, -1));
    setWorkingSessions(next);
    setHasUnsavedChanges(true);
    void validateProposed(next);
  };

  const handleDiscard = () => {
    setWorkingSessions(data.sessions.map((s, idx) => ({ ...s, id: s.id || `local-${idx}` })));
    setUndoStack([]);
    setRedoStack([]);
    setHasUnsavedChanges(false);
    setLiveValidation(data.validation);
    setSelectedIds([]);
    setStatusBanner({ type: 'info', text: 'Reverted unsaved draft changes.' });
  };

  const handleCommitDraft = async () => {
    if (!data.selectedVersion) return;
    setIsSaving(true);
    setStatusBanner(null);
    try {
      const res = await apiFetch<{
        version: { id: string; versionNumber: number };
        validation: ValidationReport;
      }>(`/timetables/${data.selectedVersion.id}/commit-draft`, {
        method: 'POST',
        body: JSON.stringify({
          sessions: workingSessions,
          changeDescription: 'Committed validated edits from Full Timetable Editor',
        }),
      });
      setHasUnsavedChanges(false);
      setUndoStack([]);
      setRedoStack([]);
      setLiveValidation(res.validation);
      await onRefresh();
      await onSelectVersion(res.version.id);
      setStatusBanner({
        type: 'success',
        text: `Saved validated draft as v${res.version.versionNumber}.`,
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save draft due to hard conflicts.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleApproveOrPublish = async (action: 'approve' | 'publish') => {
    if (!data.selectedVersion) return;
    if (hasUnsavedChanges) {
      setStatusBanner({
        type: 'error',
        text: 'Save or discard your pending draft edits before approving or publishing.',
      });
      return;
    }
    try {
      await apiFetch(`/timetables/${data.selectedVersion.id}/${action}`, { method: 'POST' });
      await onRefresh();
      setStatusBanner({
        type: 'success',
        text:
          action === 'publish'
            ? `Published v${data.selectedVersion.versionNumber} across campus.`
            : `Approved v${data.selectedVersion.versionNumber}.`,
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : `Failed to ${action} version.`,
      });
    }
  };

  const handleDropOnCell = (dayOfWeek: number, periodNumber: number) => {
    if (!draggedId) return;
    const target = workingSessions.find((s) => s.id === draggedId);
    setDraggedId(null);
    if (!target) return;
    if (target.isLocked) {
      setStatusBanner({
        type: 'error',
        text: 'Locked session cannot be moved until unlocked by the administrator.',
      });
      return;
    }
    const next = workingSessions.map((s) =>
      s.id === target.id ? { ...s, dayOfWeek, startPeriod: periodNumber } : s
    );
    applyMutation(next, `Moved session to ${DAY_NAMES[dayOfWeek]} P${periodNumber}`);
  };

  const handleSwapSelected = () => {
    if (selectedIds.length !== 2) {
      setStatusBanner({ type: 'error', text: 'Select exactly 2 unlocked sessions to swap.' });
      return;
    }
    const [idA, idB] = selectedIds;
    const a = workingSessions.find((s) => s.id === idA);
    const b = workingSessions.find((s) => s.id === idB);
    if (!a || !b) return;
    if (a.isLocked || b.isLocked) {
      setStatusBanner({ type: 'error', text: 'Cannot swap locked sessions.' });
      return;
    }
    const next = workingSessions.map((s) => {
      if (s.id === a.id) {
        return { ...s, dayOfWeek: b.dayOfWeek, startPeriod: b.startPeriod, roomId: b.roomId };
      }
      if (s.id === b.id) {
        return { ...s, dayOfWeek: a.dayOfWeek, startPeriod: a.startPeriod, roomId: a.roomId };
      }
      return s;
    });
    setSwapMode(false);
    setSelectedIds([]);
    applyMutation(next, 'Swapped two selected timetable sessions');
  };

  const handleBulkMoveDay = () => {
    if (selectedIds.length === 0) return;
    const lockedHit = workingSessions.some((s) => selectedIds.includes(s.id ?? '') && s.isLocked);
    if (lockedHit) {
      setStatusBanner({ type: 'error', text: 'Selection contains locked sessions. Unlock first.' });
      return;
    }
    const next = workingSessions.map((s) =>
      selectedIds.includes(s.id ?? '') ? { ...s, dayOfWeek: bulkMoveDay } : s
    );
    applyMutation(next, `Bulk moved ${selectedIds.length} session(s) to ${DAY_NAMES[bulkMoveDay]}`);
  };

  const handleBulkReassignFaculty = () => {
    if (selectedIds.length === 0 || !bulkFacultyId) return;
    const lockedHit = workingSessions.some((s) => selectedIds.includes(s.id ?? '') && s.isLocked);
    if (lockedHit) {
      setStatusBanner({ type: 'error', text: 'Selection contains locked sessions.' });
      return;
    }
    const next = workingSessions.map((s) =>
      selectedIds.includes(s.id ?? '') ? { ...s, facultyId: bulkFacultyId } : s
    );
    const fac = facultyMap.get(bulkFacultyId);
    applyMutation(next, `Bulk reassigned ${selectedIds.length} session(s) to ${fac?.name ?? ''}`);
  };

  const handleBulkChangeRoom = () => {
    if (selectedIds.length === 0 || !bulkRoomId) return;
    const lockedHit = workingSessions.some((s) => selectedIds.includes(s.id ?? '') && s.isLocked);
    if (lockedHit) {
      setStatusBanner({ type: 'error', text: 'Selection contains locked sessions.' });
      return;
    }
    const next = workingSessions.map((s) =>
      selectedIds.includes(s.id ?? '') ? { ...s, roomId: bulkRoomId } : s
    );
    const rm = roomMap.get(bulkRoomId);
    applyMutation(next, `Bulk moved ${selectedIds.length} session(s) to room ${rm?.code ?? ''}`);
  };

  const handleBulkDelete = () => {
    if (selectedIds.length === 0) return;
    const lockedHit = workingSessions.some((s) => selectedIds.includes(s.id ?? '') && s.isLocked);
    if (lockedHit) {
      setStatusBanner({ type: 'error', text: 'Cannot delete locked sessions.' });
      return;
    }
    const next = workingSessions.filter((s) => !selectedIds.includes(s.id ?? ''));
    setSelectedIds([]);
    applyMutation(next, `Cleared ${selectedIds.length} selected session(s)`);
  };

  const handleCopySelected = () => {
    const picked = workingSessions.filter((s) => selectedIds.includes(s.id ?? ''));
    if (picked.length === 0) return;
    setClipboard(picked);
    setStatusBanner({ type: 'info', text: `Copied ${picked.length} session(s) to clipboard.` });
  };

  const handlePasteToDay = (targetDay: number) => {
    if (clipboard.length === 0) return;
    const cloned = clipboard.map((c, idx) => ({
      ...c,
      id: `paste-${Date.now()}-${idx}`,
      dayOfWeek: targetDay,
      isLocked: false,
      lockScope: null,
    }));
    applyMutation(
      [...workingSessions, ...cloned],
      `Pasted ${cloned.length} session(s) onto ${DAY_NAMES[targetDay]}`
    );
  };

  const handleDuplicateDay = () => {
    const sourceSessions = filteredSessions.filter((s) => s.dayOfWeek === duplicateSourceDay);
    if (sourceSessions.length === 0) {
      setStatusBanner({
        type: 'error',
        text: `No sessions in current view on ${DAY_NAMES[duplicateSourceDay]} to duplicate.`,
      });
      return;
    }
    const cloned = sourceSessions.map((s, idx) => ({
      ...s,
      id: `dup-${Date.now()}-${idx}`,
      dayOfWeek: duplicateTargetDay,
      isLocked: false,
      lockScope: null,
    }));
    applyMutation(
      [...workingSessions, ...cloned],
      `Duplicated ${DAY_NAMES[duplicateSourceDay]} schedule onto ${DAY_NAMES[duplicateTargetDay]}`
    );
  };

  const handleSelectAllDay = (day: number) => {
    const ids = filteredSessions.filter((s) => s.dayOfWeek === day).map((s) => s.id ?? '');
    setMultiSelectMode(true);
    setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])));
  };

  const handleToggleLockScope = async (
    lock: boolean,
    lockScope: LockScope,
    extra: { sessionId?: string; dayOfWeek?: number }
  ) => {
    if (!data.selectedVersion) return;
    if (hasUnsavedChanges) {
      const next = workingSessions.map((s) => {
        const match =
          (lockScope === 'SESSION' && s.id === extra.sessionId) ||
          (lockScope === 'DAY' && s.dayOfWeek === extra.dayOfWeek) ||
          (lockScope === 'GROUP' && s.studentGroupId === selectedGroupId) ||
          (lockScope === 'DEPARTMENT' &&
            groupMap.get(s.studentGroupId)?.departmentId === selectedDeptId) ||
          (lockScope === 'FACULTY' && s.facultyId === selectedFacultyId);
        return match ? { ...s, isLocked: lock, lockScope: lock ? lockScope : null } : s;
      });
      setWorkingSessions(next);
      setStatusBanner({
        type: 'info',
        text: `${lock ? 'Locked' : 'Unlocked'} ${lockScope.toLowerCase()} in working draft.`,
      });
      return;
    }

    try {
      await apiFetch(`/timetables/${data.selectedVersion.id}/toggle-lock`, {
        method: 'POST',
        body: JSON.stringify({
          lock,
          scope: lockScope,
          sessionId: extra.sessionId,
          dayOfWeek: extra.dayOfWeek,
          studentGroupId: lockScope === 'GROUP' ? selectedGroupId : undefined,
          departmentId: lockScope === 'DEPARTMENT' ? selectedDeptId : undefined,
          facultyId: lockScope === 'FACULTY' ? selectedFacultyId : undefined,
        }),
      });
      await onRefresh();
      setStatusBanner({
        type: 'success',
        text: `${lock ? 'Locked' : 'Unlocked'} ${lockScope.toLowerCase()} protection.`,
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Lock update failed.',
      });
    }
  };

  const conflictingSessionIds = useMemo(() => {
    const set = new Set<string>();
    for (const c of liveValidation?.conflicts ?? []) {
      for (const sid of c.sessionIds) set.add(sid);
    }
    return set;
  }, [liveValidation]);

  const workingDays = data.activeTerm.workingDays;

  return (
    <div className="space-y-5">
      {/* Control Toolbar */}
      <NeuCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Scope Selector */}
          <div className="flex flex-wrap items-center gap-2.5">
            <NeuTabs
              variant="pill"
              value={scope}
              onChange={setScope}
              items={[
                { id: 'ENTIRE_COLLEGE', label: 'College' },
                { id: 'DEPARTMENT', label: 'Department' },
                { id: 'PROGRAM', label: 'Program' },
                { id: 'SEMESTER', label: 'Semester' },
                { id: 'GROUP', label: 'Section' },
                { id: 'FACULTY', label: 'Faculty' },
                { id: 'ROOM', label: 'Room' },
              ]}
            />

            {scope === 'DEPARTMENT' && (
              <select
                value={selectedDeptId}
                onChange={(e) => setSelectedDeptId(e.target.value)}
                className="neu-input px-3 py-1.5 text-xs text-[#242522]"
              >
                {data.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            )}
            {scope === 'PROGRAM' && (
              <select
                value={selectedProgramId}
                onChange={(e) => setSelectedProgramId(e.target.value)}
                className="neu-input px-3 py-1.5 text-xs text-[#242522]"
              >
                {data.programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            )}
            {scope === 'SEMESTER' && (
              <select
                value={selectedSemester}
                onChange={(e) => setSelectedSemester(Number(e.target.value))}
                className="neu-input px-3 py-1.5 text-xs text-[#242522]"
              >
                {(availableSemesters.length > 0 ? availableSemesters : [3, 5]).map((s) => (
                  <option key={s} value={s}>
                    {s === 3 ? '3rd Semester' : s === 5 ? '5th Semester' : `Semester ${s}`}
                  </option>
                ))}
              </select>
            )}
            {scope === 'GROUP' && (
              <select
                value={selectedGroupId}
                onChange={(e) => setSelectedGroupId(e.target.value)}
                className="neu-input px-3 py-1.5 text-xs text-[#242522]"
              >
                {data.studentGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} · Sem {g.semester} ({g.studentCount} students)
                  </option>
                ))}
              </select>
            )}
            {scope === 'FACULTY' && (
              <select
                value={selectedFacultyId}
                onChange={(e) => setSelectedFacultyId(e.target.value)}
                className="neu-input px-3 py-1.5 text-xs text-[#242522]"
              >
                {data.faculty.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.employeeCode})
                  </option>
                ))}
              </select>
            )}
            {scope === 'ROOM' && (
              <select
                value={selectedRoomId}
                onChange={(e) => setSelectedRoomId(e.target.value)}
                className="neu-input px-3 py-1.5 text-xs text-[#242522]"
              >
                {data.rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} — {r.name} (cap {r.capacity})
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Search, Zoom, Undo/Redo, Selection Mode */}
          <div className="flex flex-wrap items-center gap-2">
            <NeuInput
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter subject, faculty, room..."
              leadingIcon={<Search className="w-3.5 h-3.5" />}
              containerClassName="w-52"
              className="py-1.5"
            />

            <NeuButton
              size="sm"
              variant="secondary"
              onClick={() => setCompactZoom((z) => !z)}
              title="Toggle grid density"
            >
              {compactZoom ? <ZoomIn className="w-3.5 h-3.5" /> : <ZoomOut className="w-3.5 h-3.5" />}
            </NeuButton>

            <NeuButton
              size="sm"
              variant="secondary"
              disabled={undoStack.length === 0}
              onClick={handleUndo}
              title="Undo"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Undo</span>
            </NeuButton>

            <NeuButton
              size="sm"
              variant="secondary"
              disabled={redoStack.length === 0}
              onClick={handleRedo}
              title="Redo"
            >
              <Redo2 className="w-3.5 h-3.5" />
              <span>Redo</span>
            </NeuButton>

            <NeuChip
              label={`Multi-Select (${selectedIds.length})`}
              selected={multiSelectMode}
              onClick={() => {
                setMultiSelectMode((m) => !m);
                setSwapMode(false);
              }}
            />

            <NeuChip
              label="Swap Two"
              icon={<ArrowLeftRight className="w-3.5 h-3.5" />}
              selected={swapMode}
              onClick={() => {
                setSwapMode((s) => !s);
                setMultiSelectMode(true);
                setSelectedIds([]);
              }}
            />
          </div>
        </div>

        {/* Second Toolbar Row: Scope Locking, Day Duplication, Save/Approve/Publish */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E2E0D8]">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {(scope === 'GROUP' || scope === 'DEPARTMENT' || scope === 'FACULTY') && (
              <>
                <NeuButton
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    handleToggleLockScope(
                      true,
                      scope === 'GROUP' ? 'GROUP' : scope === 'DEPARTMENT' ? 'DEPARTMENT' : 'FACULTY',
                      {}
                    )
                  }
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Lock View</span>
                </NeuButton>
                <NeuButton
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    handleToggleLockScope(
                      false,
                      scope === 'GROUP' ? 'GROUP' : scope === 'DEPARTMENT' ? 'DEPARTMENT' : 'FACULTY',
                      {}
                    )
                  }
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Unlock View</span>
                </NeuButton>
              </>
            )}

            <div className="flex items-center gap-1.5 pl-2 border-l border-[#E2E0D8]">
              <span className="text-[#777872]">Duplicate:</span>
              <select
                value={duplicateSourceDay}
                onChange={(e) => setDuplicateSourceDay(Number(e.target.value))}
                className="neu-input px-2.5 py-1 text-xs text-[#242522]"
              >
                {workingDays.map((d) => (
                  <option key={d} value={d}>
                    {DAY_NAMES[d]}
                  </option>
                ))}
              </select>
              <span className="text-[#777872]">to</span>
              <select
                value={duplicateTargetDay}
                onChange={(e) => setDuplicateTargetDay(Number(e.target.value))}
                className="neu-input px-2.5 py-1 text-xs text-[#242522]"
              >
                {workingDays.map((d) => (
                  <option key={d} value={d}>
                    {DAY_NAMES[d]}
                  </option>
                ))}
              </select>
              <NeuButton size="sm" variant="secondary" onClick={handleDuplicateDay}>
                <CopyPlus className="w-3.5 h-3.5" />
                <span>Copy Day</span>
              </NeuButton>
            </div>
          </div>

          {/* Draft & Version Commit Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={data.selectedVersion?.id ?? ''}
              onChange={(e) => {
                if (!hasUnsavedChanges) void onSelectVersion(e.target.value);
              }}
              disabled={hasUnsavedChanges}
              className="neu-input px-3 py-1.5 text-xs text-[#242522] disabled:opacity-50"
            >
              {data.timetableVersions.map((v) => (
                <option key={v.id} value={v.id}>
                  v{v.versionNumber} · {v.status} · {v.label}
                </option>
              ))}
            </select>

            {hasUnsavedChanges ? (
              <>
                <NeuButton size="sm" variant="secondary" onClick={handleDiscard}>
                  Discard
                </NeuButton>
                <NeuButton
                  size="sm"
                  variant="primary"
                  disabled={isSaving || (liveValidation !== null && !liveValidation.isValid)}
                  onClick={handleCommitDraft}
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSaving ? 'Saving Draft...' : 'Confirm & Save Draft'}</span>
                </NeuButton>
              </>
            ) : (
              <>
                <NeuButton
                  size="sm"
                  variant="secondary"
                  onClick={() => handleApproveOrPublish('approve')}
                  disabled={data.selectedVersion?.status === 'PUBLISHED'}
                >
                  Approve
                </NeuButton>
                <NeuButton
                  size="sm"
                  variant="primary"
                  onClick={() => handleApproveOrPublish('publish')}
                  disabled={data.selectedVersion?.status === 'PUBLISHED'}
                >
                  {data.selectedVersion?.status === 'PUBLISHED' ? 'Published' : 'Publish Version'}
                </NeuButton>
              </>
            )}
          </div>
        </div>

        {/* Multi-Select / Bulk Action Bar */}
        {(multiSelectMode || selectedIds.length > 0 || clipboard.length > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-[16px] neu-inset text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-[#242522] tabular-nums">
                {selectedIds.length} Selected
              </span>
              {swapMode && (
                <NeuButton
                  size="sm"
                  variant="primary"
                  onClick={handleSwapSelected}
                  disabled={selectedIds.length !== 2}
                >
                  Execute Swap ({selectedIds.length}/2)
                </NeuButton>
              )}

              <div className="flex items-center gap-1.5 pl-2 border-l border-[#E2E0D8]">
                <select
                  value={bulkMoveDay}
                  onChange={(e) => setBulkMoveDay(Number(e.target.value))}
                  className="neu-input px-2 py-1 text-xs text-[#242522]"
                >
                  {workingDays.map((d) => (
                    <option key={d} value={d}>
                      {DAY_NAMES[d]}
                    </option>
                  ))}
                </select>
                <NeuButton
                  size="sm"
                  variant="secondary"
                  onClick={handleBulkMoveDay}
                  disabled={selectedIds.length === 0}
                >
                  Move Day
                </NeuButton>
              </div>

              <div className="flex items-center gap-1.5 pl-2 border-l border-[#E2E0D8]">
                <select
                  value={bulkFacultyId}
                  onChange={(e) => setBulkFacultyId(e.target.value)}
                  className="neu-input px-2 py-1 text-xs text-[#242522] max-w-[140px]"
                >
                  {data.faculty.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
                <NeuButton
                  size="sm"
                  variant="secondary"
                  onClick={handleBulkReassignFaculty}
                  disabled={selectedIds.length === 0}
                >
                  Reassign Faculty
                </NeuButton>
              </div>

              <div className="flex items-center gap-1.5 pl-2 border-l border-[#E2E0D8]">
                <select
                  value={bulkRoomId}
                  onChange={(e) => setBulkRoomId(e.target.value)}
                  className="neu-input px-2 py-1 text-xs text-[#242522]"
                >
                  {data.rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code}
                    </option>
                  ))}
                </select>
                <NeuButton
                  size="sm"
                  variant="secondary"
                  onClick={handleBulkChangeRoom}
                  disabled={selectedIds.length === 0}
                >
                  Change Room
                </NeuButton>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <NeuButton
                size="sm"
                variant="secondary"
                onClick={handleCopySelected}
                disabled={selectedIds.length === 0}
              >
                <ClipboardCopy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </NeuButton>
              {clipboard.length > 0 && (
                <NeuButton
                  size="sm"
                  variant="primary"
                  onClick={() => handlePasteToDay(bulkMoveDay)}
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>
                    Paste ({clipboard.length}) to {DAY_NAMES[bulkMoveDay]}
                  </span>
                </NeuButton>
              )}
              <NeuButton
                size="sm"
                variant="danger"
                onClick={handleBulkDelete}
                disabled={selectedIds.length === 0}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </NeuButton>
              <NeuButton size="sm" variant="ghost" onClick={() => setSelectedIds([])}>
                Deselect
              </NeuButton>
            </div>
          </div>
        )}
      </NeuCard>

      {/* Live Validation & Status Feedback Banner */}
      {(statusBanner || (liveValidation && !liveValidation.isValid)) && (
        <NeuAlert
          tone={
            liveValidation && !liveValidation.isValid
              ? 'error'
              : statusBanner?.type === 'error'
              ? 'error'
              : statusBanner?.type === 'success'
              ? 'success'
              : 'info'
          }
          onDismiss={statusBanner ? () => setStatusBanner(null) : undefined}
        >
          <div className="space-y-1">
            <div>
              {isValidating
                ? 'Validating proposed changes against 12 hard constraints...'
                : liveValidation && !liveValidation.isValid
                ? `${liveValidation.hardConflictCount} Hard Constraint Violation(s) — Resolve before saving`
                : statusBanner?.text}
            </div>
            {liveValidation && liveValidation.conflicts.length > 0 && (
              <ul className="pl-4 list-disc space-y-0.5 text-[11px]">
                {liveValidation.conflicts.slice(0, 5).map((c) => (
                  <li key={c.id}>
                    <span className="font-semibold">{c.type}:</span> {c.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </NeuAlert>
      )}

      {/* Interactive Timetable Grid (Rows = Periods, Columns = Working Days) */}
      <NeuCard padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse min-w-[960px]">
            <thead>
              <tr className="neu-table-head">
                <th className="w-36 px-3.5 py-3 text-left text-xs font-bold border-r border-[#E2E0D8]">
                  Time Period
                </th>
                {workingDays.map((day) => {
                  const dayLocked =
                    filteredSessions.length > 0 &&
                    filteredSessions
                      .filter((s) => s.dayOfWeek === day)
                      .every((s) => s.isLocked) &&
                    filteredSessions.some((s) => s.dayOfWeek === day);
                  return (
                    <th
                      key={day}
                      className="px-3.5 py-3 text-left text-xs font-bold border-r border-[#E2E0D8] last:border-r-0"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span>{DAY_NAMES[day]}</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleSelectAllDay(day)}
                            title={`Select all ${DAY_NAMES[day]} sessions`}
                            className="text-[10px] px-2 py-0.5 rounded-[8px] neu-btn-secondary font-semibold cursor-pointer"
                          >
                            Select
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleToggleLockScope(!dayLocked, 'DAY', { dayOfWeek: day })
                            }
                            title={dayLocked ? 'Unlock day' : 'Lock entire day'}
                            className={`p-1 rounded-[8px] cursor-pointer transition-colors ${
                              dayLocked
                                ? 'bg-[#9BECCE] text-[#242522]'
                                : 'text-[#777872] hover:bg-[#F8F7F2] hover:text-[#242522]'
                            }`}
                          >
                            {dayLocked ? (
                              <Lock className="w-3 h-3" />
                            ) : (
                              <Unlock className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </div>
                    </th>
                  );
                })}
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
                      <td className="px-3.5 py-2.5 text-xs font-mono tabular-nums border-r border-[#E2E0D8]">
                        <div className="font-bold">{slot.label}</div>
                        <div className="text-[11px] text-[#777872]">
                          {slot.startTime}–{slot.endTime}
                        </div>
                      </td>
                      <td
                        colSpan={workingDays.length}
                        className="px-4 py-2.5 text-center text-xs font-semibold tracking-wide"
                      >
                        Institutional Lunch Recess · Labs cannot span across this break
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr
                    key={slot.id}
                    className="border-b border-[#E2E0D8] last:border-b-0 align-top"
                  >
                    <td className="px-3.5 py-3 bg-[#ECEAE3]/45 border-r border-[#E2E0D8] text-xs">
                      <div className="font-bold text-[#242522]">{slot.label}</div>
                      <div className="font-mono tabular-nums text-[11px] text-[#777872] mt-0.5">
                        {slot.startTime}–{slot.endTime}
                      </div>
                    </td>

                    {workingDays.map((day) => {
                      const cellSessions = filteredSessions.filter(
                        (s) =>
                          s.dayOfWeek === day &&
                          slot.periodNumber >= s.startPeriod &&
                          slot.periodNumber < s.startPeriod + s.duration
                      );

                      return (
                        <td
                          key={`${day}-${slot.periodNumber}`}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => handleDropOnCell(day, slot.periodNumber)}
                          className={`p-2 border-r border-[#E2E0D8] last:border-r-0 ${
                            compactZoom ? 'min-h-[60px]' : 'min-h-[92px]'
                          } bg-[#F2F1EC]/45 hover:bg-[#ECEAE3]/60 transition-colors`}
                        >
                          <div className="space-y-2">
                            {cellSessions.map((session) => {
                              const isContinuation = session.startPeriod !== slot.periodNumber;
                              const sub = subjectMap.get(session.subjectId);
                              const fac = facultyMap.get(session.facultyId);
                              const rm = roomMap.get(session.roomId);
                              const grp = groupMap.get(session.studentGroupId);
                              const sid = session.id ?? '';
                              const isSelected = selectedIds.includes(sid);
                              const isConflict = conflictingSessionIds.has(sid);

                              const cardClasses = isConflict
                                ? 'bg-[#E99A96]/45 border border-[#E99A96] rounded-[14px] text-[#242522]'
                                : isSelected
                                ? 'neu-chip-selected'
                                : session.sessionType === 'PRACTICAL'
                                ? 'neu-surface-sm !bg-[#E4F4EE] border-[#BFEAD9]'
                                : 'neu-surface-sm hover:bg-white';

                              return (
                                <div
                                  key={`${sid}-${slot.periodNumber}`}
                                  draggable={!session.isLocked && !isContinuation}
                                  onDragStart={() => setDraggedId(sid)}
                                  onClick={() => {
                                    if (multiSelectMode) {
                                      setSelectedIds((prev) =>
                                        prev.includes(sid)
                                          ? prev.filter((x) => x !== sid)
                                          : [...prev, sid]
                                      );
                                    } else {
                                      setEditingSession({ isNew: false, session: { ...session } });
                                    }
                                  }}
                                  className={`${
                                    compactZoom ? 'p-2' : 'p-2.5'
                                  } cursor-pointer transition-all ${cardClasses}`}
                                >
                                  <div className="flex items-start justify-between gap-1.5">
                                    <div className="min-w-0">
                                      <div className="text-xs font-bold text-[#242522] truncate">
                                        {sub?.code} · {sub?.name}
                                        {isContinuation ? ' (Cont.)' : ''}
                                      </div>
                                      {!compactZoom && (
                                        <div className="mt-1 text-[11px] text-[#777872] truncate">
                                          {fac?.name}
                                        </div>
                                      )}
                                      <div className="mt-1 text-[11px] font-mono tabular-nums text-[#777872] truncate">
                                        {rm?.code} · {grp?.name} · {session.sessionType} ·{' '}
                                        {session.duration}p
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void handleToggleLockScope(!session.isLocked, 'SESSION', {
                                          sessionId: sid,
                                        });
                                      }}
                                      title={session.isLocked ? 'Unlock session' : 'Lock session'}
                                      className={`p-1 rounded-[8px] shrink-0 cursor-pointer ${
                                        session.isLocked
                                          ? 'bg-[#9BECCE] text-[#242522]'
                                          : 'text-[#777872] hover:bg-[#ECEAE3] hover:text-[#242522]'
                                      }`}
                                    >
                                      {session.isLocked ? (
                                        <Lock className="w-3.5 h-3.5" />
                                      ) : (
                                        <Unlock className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}

                            {cellSessions.length === 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingSession({
                                    isNew: true,
                                    session: {
                                      id: `new-${Date.now()}`,
                                      studentGroupId:
                                        scope === 'GROUP'
                                          ? selectedGroupId
                                          : data.studentGroups[0]?.id ?? '',
                                      subjectId: data.subjects[0]?.id ?? '',
                                      facultyId:
                                        scope === 'FACULTY'
                                          ? selectedFacultyId
                                          : data.faculty[0]?.id ?? '',
                                      roomId:
                                        scope === 'ROOM'
                                          ? selectedRoomId
                                          : data.rooms[0]?.id ?? '',
                                      dayOfWeek: day,
                                      startPeriod: slot.periodNumber,
                                      duration: 1,
                                      sessionType: 'THEORY',
                                      isLocked: false,
                                    },
                                  })
                                }
                                className="w-full py-2.5 rounded-[12px] border border-dashed border-transparent hover:border-[#80DDB9] hover:bg-[#F8F7F2] text-[11px] text-transparent hover:text-[#242522] flex items-center justify-center gap-1 transition-all cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Add</span>
                              </button>
                            )}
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

      {/* Edit / Create Session Modal */}
      {editingSession && (
        <div className="fixed inset-0 z-50 bg-[#242522]/30 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="neu-container bg-[#F8F7F2] w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E0D8] pb-3">
              <h3 className="text-base font-bold text-[#242522]">
                {editingSession.isNew ? 'Create Timetable Session' : 'Edit Timetable Session'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingSession(null)}
                className="p-1.5 rounded-[10px] text-[#777872] hover:bg-[#ECEAE3] hover:text-[#242522] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-[#242522] mb-1">Student Group</label>
                <select
                  value={editingSession.session.studentGroupId}
                  onChange={(e) =>
                    setEditingSession({
                      ...editingSession,
                      session: { ...editingSession.session, studentGroupId: e.target.value },
                    })
                  }
                  className="w-full neu-input px-3 py-2 text-xs text-[#242522]"
                >
                  {data.studentGroups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#242522] mb-1">Subject</label>
                <select
                  value={editingSession.session.subjectId}
                  onChange={(e) => {
                    const subj = subjectMap.get(e.target.value);
                    setEditingSession({
                      ...editingSession,
                      session: {
                        ...editingSession.session,
                        subjectId: e.target.value,
                        sessionType: (subj?.sessionType ?? 'THEORY') as SessionType,
                      },
                    });
                  }}
                  className="w-full neu-input px-3 py-2 text-xs text-[#242522]"
                >
                  {data.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#242522] mb-1">Faculty Member</label>
                <select
                  value={editingSession.session.facultyId}
                  onChange={(e) =>
                    setEditingSession({
                      ...editingSession,
                      session: { ...editingSession.session, facultyId: e.target.value },
                    })
                  }
                  className="w-full neu-input px-3 py-2 text-xs text-[#242522]"
                >
                  {data.faculty.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#242522] mb-1">Classroom / Lab</label>
                <select
                  value={editingSession.session.roomId}
                  onChange={(e) =>
                    setEditingSession({
                      ...editingSession,
                      session: { ...editingSession.session, roomId: e.target.value },
                    })
                  }
                  className="w-full neu-input px-3 py-2 text-xs text-[#242522]"
                >
                  {data.rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} ({r.roomType}, cap {r.capacity})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#242522] mb-1">Day</label>
                <select
                  value={editingSession.session.dayOfWeek}
                  onChange={(e) =>
                    setEditingSession({
                      ...editingSession,
                      session: {
                        ...editingSession.session,
                        dayOfWeek: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full neu-input px-3 py-2 text-xs text-[#242522]"
                >
                  {workingDays.map((d) => (
                    <option key={d} value={d}>
                      {DAY_NAMES[d]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#242522] mb-1">Starting Period</label>
                <select
                  value={editingSession.session.startPeriod}
                  onChange={(e) =>
                    setEditingSession({
                      ...editingSession,
                      session: {
                        ...editingSession.session,
                        startPeriod: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full neu-input px-3 py-2 text-xs text-[#242522]"
                >
                  {data.timeSlots
                    .filter((t) => !t.isBreak)
                    .map((t) => (
                      <option key={t.id} value={t.periodNumber}>
                        {t.label} ({t.startTime})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#242522] mb-1">
                  Duration (Periods)
                </label>
                <select
                  value={editingSession.session.duration}
                  onChange={(e) =>
                    setEditingSession({
                      ...editingSession,
                      session: {
                        ...editingSession.session,
                        duration: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full neu-input px-3 py-2 text-xs text-[#242522]"
                >
                  <option value={1}>1 Period</option>
                  <option value={2}>2 Consecutive Periods</option>
                  <option value={3}>3 Consecutive Periods</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#242522] mb-1">Session Type</label>
                <select
                  value={editingSession.session.sessionType}
                  onChange={(e) =>
                    setEditingSession({
                      ...editingSession,
                      session: {
                        ...editingSession.session,
                        sessionType: e.target.value as SessionType,
                      },
                    })
                  }
                  className="w-full neu-input px-3 py-2 text-xs text-[#242522]"
                >
                  <option value="THEORY">THEORY</option>
                  <option value="PRACTICAL">PRACTICAL</option>
                  <option value="SEMINAR">SEMINAR</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-[#E2E0D8]">
              {!editingSession.isNew ? (
                <NeuButton
                  variant="danger"
                  size="sm"
                  disabled={editingSession.session.isLocked}
                  onClick={() => {
                    const next = workingSessions.filter(
                      (s) => s.id !== editingSession.session.id
                    );
                    setEditingSession(null);
                    applyMutation(next, 'Deleted timetable session');
                  }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Session</span>
                </NeuButton>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <NeuButton variant="secondary" onClick={() => setEditingSession(null)}>
                  Cancel
                </NeuButton>
                <NeuButton
                  variant="primary"
                  onClick={() => {
                    const updated = editingSession.session;
                    const next = editingSession.isNew
                      ? [...workingSessions, updated]
                      : workingSessions.map((s) => (s.id === updated.id ? updated : s));
                    setEditingSession(null);
                    applyMutation(
                      next,
                      editingSession.isNew
                        ? 'Added new timetable session'
                        : 'Updated timetable session'
                    );
                  }}
                >
                  Apply to Draft
                </NeuButton>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
