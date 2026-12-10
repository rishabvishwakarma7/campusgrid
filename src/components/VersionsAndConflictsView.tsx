import { useState } from 'react';
import {
  CheckCircle2,
  GitBranch,
  GitCompare,
  RotateCcw,
  Wrench,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { BootstrapData, SessionPlacement } from '../types/campus.ts';
import { NeuAlert, NeuButton, NeuCard, NeuEmptyState } from './ui/NeuPrimitives.tsx';

interface VersionsAndConflictsViewProps {
  mode: 'versions' | 'conflicts';
  data: BootstrapData;
  onRefresh: () => Promise<void>;
  onSelectVersion: (versionId: string) => Promise<void>;
}

export function VersionsAndConflictsView({
  mode,
  data,
  onRefresh,
  onSelectVersion,
}: VersionsAndConflictsViewProps) {
  const [compareA, setCompareA] = useState(data.timetableVersions[0]?.id ?? '');
  const [compareB, setCompareB] = useState(
    data.timetableVersions[1]?.id ?? data.timetableVersions[0]?.id ?? ''
  );
  const [diffResult, setDiffResult] = useState<{
    added: SessionPlacement[];
    removed: SessionPlacement[];
    unchangedCount: number;
  } | null>(null);

  const [repairFacultyId, setRepairFacultyId] = useState(data.faculty[0]?.id ?? '');
  const [repairDay, setRepairDay] = useState<number>(4);
  const [repairResultMsg, setRepairResultMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const groupMap = new Map(data.studentGroups.map((g) => [g.id, g]));
  const subjectMap = new Map(data.subjects.map((s) => [s.id, s]));

  const handleCompare = async () => {
    if (!compareA || !compareB) return;
    setError(null);
    try {
      const res = await apiFetch<{
        added: SessionPlacement[];
        removed: SessionPlacement[];
        unchangedCount: number;
      }>(`/timetables/${compareA}/compare/${compareB}`);
      setDiffResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Comparison failed.');
    }
  };

  const handleRepair = async () => {
    if (!data.selectedVersion) return;
    setBusy(true);
    setError(null);
    setRepairResultMsg(null);
    try {
      const res = await apiFetch<{
        version: { id: string; versionNumber: number };
        summary: string[];
      }>(`/timetables/${data.selectedVersion.id}/repair`, {
        method: 'POST',
        body: JSON.stringify({
          unavailableFacultyId: repairFacultyId || undefined,
          unavailableDays: repairDay ? [repairDay] : undefined,
          preferAlternativeFaculty: true,
        }),
      });
      await onRefresh();
      await onSelectVersion(res.version.id);
      setRepairResultMsg(
        `Created repaired draft v${res.version.versionNumber}: ${res.summary.join(' ')}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Auto-repair failed.');
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'versions') {
    return (
      <div className="space-y-6">
        {error && (
          <NeuAlert tone="error" onDismiss={() => setError(null)}>
            {error}
          </NeuAlert>
        )}

        <NeuCard padding="none" className="overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E0D8] flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[10px] bg-[#9BECCE] text-[#242522] flex items-center justify-center">
              <GitBranch className="w-4 h-4" />
            </div>
            <h2 className="text-sm font-bold text-[#242522]">
              Timetable Versions & Release Governance
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="neu-table-head">
                <tr>
                  <th className="px-4 py-3 font-semibold">Version</th>
                  <th className="px-4 py-3 font-semibold">Label</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Source</th>
                  <th className="px-4 py-3 font-semibold text-right">Quality</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E0D8]">
                {data.timetableVersions.map((v) => {
                  const isActive = data.selectedVersion?.id === v.id;
                  return (
                    <tr
                      key={v.id}
                      className={
                        isActive ? 'bg-[#E4F4EE]' : 'hover:bg-[#ECEAE3]/45 transition-colors'
                      }
                    >
                      <td className="px-4 py-3 font-mono font-bold text-[#242522]">
                        v{v.versionNumber}
                      </td>
                      <td className="px-4 py-3 text-[#242522] font-medium">{v.label}</td>
                      <td className="px-4 py-3 font-mono font-semibold text-[#242522]">
                        {v.status}
                      </td>
                      <td className="px-4 py-3 font-mono text-[#777872]">{v.source}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#242522]">
                        {v.qualityScore}%
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <NeuButton
                            size="sm"
                            variant={isActive ? 'primary' : 'secondary'}
                            onClick={() => void onSelectVersion(v.id)}
                          >
                            {isActive ? 'Loaded' : 'Load'}
                          </NeuButton>
                          {v.status === 'DRAFT' && (
                            <NeuButton
                              size="sm"
                              variant="primary"
                              onClick={() =>
                                void apiFetch(`/timetables/${v.id}/publish`, { method: 'POST' })
                                  .then(onRefresh)
                                  .catch((e) => setError(e.message))
                              }
                            >
                              Publish
                            </NeuButton>
                          )}
                          <NeuButton
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              void apiFetch(`/timetables/${v.id}/restore`, { method: 'POST' })
                                .then(onRefresh)
                                .catch((e) => setError(e.message))
                            }
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Restore as Draft</span>
                          </NeuButton>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </NeuCard>

        {/* Version Comparison Tool */}
        <NeuCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-[10px] bg-[#E4F4EE] text-[#242522] flex items-center justify-center">
                <GitCompare className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-[#242522]">Compare Two Versions</h3>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={compareA}
                onChange={(e) => setCompareA(e.target.value)}
                className="neu-input px-3 py-1.5 text-xs text-[#242522]"
              >
                {data.timetableVersions.map((v) => (
                  <option key={v.id} value={v.id}>
                    v{v.versionNumber} · {v.label}
                  </option>
                ))}
              </select>
              <span className="text-[#777872]">vs</span>
              <select
                value={compareB}
                onChange={(e) => setCompareB(e.target.value)}
                className="neu-input px-3 py-1.5 text-xs text-[#242522]"
              >
                {data.timetableVersions.map((v) => (
                  <option key={v.id} value={v.id}>
                    v{v.versionNumber} · {v.label}
                  </option>
                ))}
              </select>
              <NeuButton variant="primary" onClick={handleCompare}>
                Compare Diff
              </NeuButton>
            </div>
          </div>

          {diffResult && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs pt-4 border-t border-[#E2E0D8]">
              <NeuCard variant="subtle" padding="sm">
                <div className="text-[#777872]">Unchanged Sessions</div>
                <div className="mt-1 text-xl font-bold font-mono tabular-nums text-[#242522]">
                  {diffResult.unchangedCount}
                </div>
              </NeuCard>
              <div className="p-4 rounded-[14px] bg-[#A5E5CF]/35 border border-[#80DDB9]/60">
                <div className="text-[#242522] font-bold">
                  Added / New Placements ({diffResult.added.length})
                </div>
                <div className="mt-2 space-y-1 max-h-32 overflow-y-auto">
                  {diffResult.added.map((s, i) => (
                    <div key={i} className="font-mono text-[11px] text-[#242522]">
                      {groupMap.get(s.studentGroupId)?.name} · {subjectMap.get(s.subjectId)?.code} ·
                      D{s.dayOfWeek} P{s.startPeriod}
                    </div>
                  ))}
                </div>
              </div>
              <div className="p-4 rounded-[14px] bg-[#F3D98B]/40 border border-[#E2E0D8]">
                <div className="text-[#242522] font-bold">
                  Removed / Replaced ({diffResult.removed.length})
                </div>
                <div className="mt-2 space-y-1 max-h-32 overflow-y-auto">
                  {diffResult.removed.map((s, i) => (
                    <div key={i} className="font-mono text-[11px] text-[#242522]">
                      {groupMap.get(s.studentGroupId)?.name} · {subjectMap.get(s.subjectId)?.code} ·
                      D{s.dayOfWeek} P{s.startPeriod}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </NeuCard>
      </div>
    );
  }

  const conflicts = data.validation?.conflicts ?? [];

  return (
    <div className="space-y-6">
      {error && (
        <NeuAlert tone="error" onDismiss={() => setError(null)}>
          {error}
        </NeuAlert>
      )}
      {repairResultMsg && (
        <NeuAlert tone="success" onDismiss={() => setRepairResultMsg(null)}>
          {repairResultMsg}
        </NeuAlert>
      )}

      {/* Repair Simulator */}
      <NeuCard className="space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[10px] bg-[#9BECCE] text-[#242522] flex items-center justify-center">
            <Wrench className="w-4 h-4" />
          </div>
          <h2 className="text-sm font-bold text-[#242522]">
            Minimal-Disruption Timetable Repair Engine
          </h2>
        </div>
        <p className="text-xs text-[#777872]">
          Handle unexpected faculty absences or repair existing scheduling conflicts while keeping
          unaffected departments and locked sessions untouched.
        </p>
        <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
          <select
            value={repairFacultyId}
            onChange={(e) => setRepairFacultyId(e.target.value)}
            className="neu-input px-3 py-2 text-xs text-[#242522]"
          >
            {data.faculty.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} ({f.employeeCode})
              </option>
            ))}
          </select>
          <select
            value={repairDay}
            onChange={(e) => setRepairDay(Number(e.target.value))}
            className="neu-input px-3 py-2 text-xs text-[#242522]"
          >
            <option value={1}>Unavailable Monday</option>
            <option value={2}>Unavailable Tuesday</option>
            <option value={3}>Unavailable Wednesday</option>
            <option value={4}>Unavailable Thursday</option>
            <option value={5}>Unavailable Friday</option>
            <option value={6}>Unavailable Saturday</option>
          </select>
          <NeuButton variant="primary" disabled={busy} onClick={handleRepair}>
            {busy ? 'Computing Minimal Repair...' : 'Find Replacement & Repair Draft'}
          </NeuButton>
        </div>
      </NeuCard>

      {/* Active Conflict List */}
      <NeuCard className="space-y-3">
        <div className="flex items-center justify-between border-b border-[#E2E0D8] pb-3">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-[#242522]">
              Independent Validator Report — v{data.selectedVersion?.versionNumber ?? 1}
            </h3>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#777872]">
            {conflicts.length} conflict(s) across {data.sessions.length} sessions
          </span>
        </div>

        {conflicts.length === 0 ? (
          <NeuEmptyState
            icon={<CheckCircle2 className="w-6 h-6 text-[#242522]" />}
            title="Zero hard conflicts detected"
            description="All faculty, room, student-group, laboratory continuity, and workload constraints pass verification."
          />
        ) : (
          <div className="divide-y divide-[#E2E0D8]">
            {conflicts.map((c) => (
              <div key={c.id} className="py-3 space-y-1 text-xs">
                <div className="inline-block px-2 py-0.5 rounded-full bg-[#E99A96]/60 font-semibold text-[#242522] text-[11px]">
                  {c.severity} · {c.type}
                </div>
                <div className="text-[#242522] font-medium pt-1">{c.message}</div>
                <div className="text-[#777872]">Suggested resolution: {c.suggestion}</div>
              </div>
            ))}
          </div>
        )}
      </NeuCard>
    </div>
  );
}
