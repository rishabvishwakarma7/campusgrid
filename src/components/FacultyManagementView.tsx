import { useMemo, useState } from 'react';
import { Plus, Save, Trash2, Users } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { AvailabilityStatus, BootstrapData } from '../types/campus.ts';
import {
  NeuAlert,
  NeuButton,
  NeuCard,
  NeuChip,
  NeuEmptyState,
  NeuProgress,
} from './ui/NeuPrimitives.tsx';

interface FacultyManagementViewProps {
  section: 'faculty-directory' | 'faculty-availability' | 'faculty-workload';
  data: BootstrapData;
  onRefresh: () => Promise<void>;
}

const DEFAULT_DAYS = [1, 2, 3, 4, 5];
const DAY_LABELS: Record<number, string> = {
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
};

export function FacultyManagementView({
  section,
  data,
  onRefresh,
}: FacultyManagementViewProps) {
  const days = data.activeTerm.workingDays.length > 0 ? data.activeTerm.workingDays : DEFAULT_DAYS;
  const [selectedFacultyId, setSelectedFacultyId] = useState(data.faculty[0]?.id ?? '');
  const [error, setError] = useState<string | null>(null);
  const [savedNote, setSavedNote] = useState<string | null>(null);

  const [empCode, setEmpCode] = useState('');
  const [facName, setFacName] = useState('');
  const [facEmail, setFacEmail] = useState('');
  const [facDeptId, setFacDeptId] = useState(data.departments[0]?.id ?? '');
  const [facDesignation, setFacDesignation] = useState('Assistant Professor');
  const [facMaxPeriods, setFacMaxPeriods] = useState(18);
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);

  const [localAvail, setLocalAvail] = useState<Record<string, AvailabilityStatus>>({});
  const [syncedFacId, setSyncedFacId] = useState<string>('');

  const deptMap = useMemo(
    () => new Map(data.departments.map((d) => [d.id, d])),
    [data.departments]
  );
  const subjMap = useMemo(() => new Map(data.subjects.map((s) => [s.id, s])), [data.subjects]);

  if (selectedFacultyId !== syncedFacId) {
    setSyncedFacId(selectedFacultyId);
    const map: Record<string, AvailabilityStatus> = {};
    for (const cell of data.facultyAvailability) {
      if (cell.facultyId === selectedFacultyId) {
        map[`${cell.dayOfWeek}:${cell.periodNumber}`] = cell.status;
      }
    }
    setLocalAvail(map);
  }

  const cycleAvailability = (day: number, period: number) => {
    const key = `${day}:${period}`;
    const curr = localAvail[key] ?? 'AVAILABLE';
    const next: AvailabilityStatus =
      curr === 'AVAILABLE'
        ? 'PREFERRED'
        : curr === 'PREFERRED'
        ? 'UNAVAILABLE'
        : 'AVAILABLE';
    setLocalAvail((prev) => ({ ...prev, [key]: next }));
    setSavedNote(null);
  };

  const handleSaveAvailability = async () => {
    setError(null);
    setSavedNote(null);
    const cells: Array<{ dayOfWeek: number; periodNumber: number; status: AvailabilityStatus }> =
      [];
    for (const d of days) {
      for (const slot of data.timeSlots.filter((t) => !t.isBreak)) {
        cells.push({
          dayOfWeek: d,
          periodNumber: slot.periodNumber,
          status: localAvail[`${d}:${slot.periodNumber}`] ?? 'AVAILABLE',
        });
      }
    }
    try {
      await apiFetch(`/faculty/${selectedFacultyId}/availability`, {
        method: 'PUT',
        body: JSON.stringify({ cells }),
      });
      await onRefresh();
      setSavedNote('Faculty weekly availability grid saved to PostgreSQL.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save availability.');
    }
  };

  const handleCreateFaculty = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/faculty', {
        method: 'POST',
        body: JSON.stringify({
          employeeCode: empCode,
          name: facName,
          email: facEmail,
          departmentId: facDeptId,
          designation: facDesignation,
          maxWeeklyPeriods: facMaxPeriods,
          qualifiedSubjectIds: selectedSubjects,
        }),
      });
      setEmpCode('');
      setFacName('');
      setFacEmail('');
      setSelectedSubjects([]);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create faculty.');
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <NeuAlert tone="error" onDismiss={() => setError(null)}>
          {error}
        </NeuAlert>
      )}
      {savedNote && (
        <NeuAlert tone="success" onDismiss={() => setSavedNote(null)}>
          {savedNote}
        </NeuAlert>
      )}

      {section === 'faculty-directory' && (
        <>
          <NeuCard>
            <form onSubmit={handleCreateFaculty} className="space-y-4">
              <h2 className="text-sm font-bold text-[#242522]">Add Faculty Member</h2>
              <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 text-xs">
                <input
                  required
                  value={empCode}
                  onChange={(e) => setEmpCode(e.target.value)}
                  placeholder="ID (SIRT-141)"
                  className="neu-input px-3.5 py-2 text-xs text-[#242522]"
                />
                <input
                  required
                  value={facName}
                  onChange={(e) => setFacName(e.target.value)}
                  placeholder="Full Name"
                  className="neu-input px-3.5 py-2 text-xs text-[#242522] sm:col-span-2"
                />
                <input
                  required
                  type="email"
                  value={facEmail}
                  onChange={(e) => setFacEmail(e.target.value)}
                  placeholder="Email"
                  className="neu-input px-3.5 py-2 text-xs text-[#242522]"
                />
                <select
                  value={facDeptId}
                  onChange={(e) => setFacDeptId(e.target.value)}
                  className="neu-input px-3 py-2 text-xs text-[#242522]"
                >
                  {data.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={4}
                  max={36}
                  value={facMaxPeriods}
                  onChange={(e) => setFacMaxPeriods(Number(e.target.value))}
                  placeholder="Max Periods"
                  className="neu-input px-3.5 py-2 text-xs text-[#242522] font-mono tabular-nums"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs">
                <input
                  value={facDesignation}
                  onChange={(e) => setFacDesignation(e.target.value)}
                  placeholder="Designation"
                  className="neu-input px-3.5 py-2 text-xs text-[#242522] w-52"
                />
                <span className="text-[#777872] font-medium">Qualified Subjects:</span>
                <div className="flex flex-wrap gap-2">
                  {data.subjects.slice(0, 8).map((s) => {
                    const checked = selectedSubjects.includes(s.id);
                    return (
                      <NeuChip
                        key={s.id}
                        label={s.code}
                        selected={checked}
                        onClick={() =>
                          setSelectedSubjects((prev) =>
                            checked ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                          )
                        }
                      />
                    );
                  })}
                </div>
              </div>

              <NeuButton type="submit" variant="primary">
                <Plus className="w-3.5 h-3.5" />
                <span>Add Faculty</span>
              </NeuButton>
            </form>
          </NeuCard>

          <NeuCard padding="none" className="overflow-hidden">
            {data.faculty.length === 0 ? (
              <NeuEmptyState
                icon={<Users className="w-5 h-5" />}
                title="No faculty members"
                description="Add an instructor above to start scheduling courses."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="neu-table-head">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Faculty ID</th>
                      <th className="px-4 py-3 font-semibold">Name & Designation</th>
                      <th className="px-4 py-3 font-semibold">Department</th>
                      <th className="px-4 py-3 font-semibold">Qualified Subjects</th>
                      <th className="px-4 py-3 font-semibold text-right">Max Cap</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E0D8]">
                    {data.faculty.map((f) => {
                      const qSubs = data.facultySubjects
                        .filter((fs) => fs.facultyId === f.id)
                        .map((fs) => subjMap.get(fs.subjectId)?.code)
                        .filter(Boolean);
                      return (
                        <tr key={f.id} className="hover:bg-[#ECEAE3]/45 transition-colors">
                          <td className="px-4 py-3 font-mono font-bold text-[#242522]">
                            {f.employeeCode}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-[#242522]">{f.name}</div>
                            <div className="text-[11px] text-[#777872]">
                              {f.designation} · {f.email}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-[#242522]">
                            {deptMap.get(f.departmentId)?.code}
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-[#777872]">
                            {qSubs.join(', ') || '—'}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-[#242522]">
                            {f.maxWeeklyPeriods}p
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                void apiFetch(`/faculty/${f.id}`, { method: 'DELETE' }).then(
                                  onRefresh
                                )
                              }
                              className="p-1.5 rounded-[10px] text-[#777872] hover:bg-[#E99A96]/40 hover:text-[#242522] cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </NeuCard>
        </>
      )}

      {section === 'faculty-availability' && (
        <NeuCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2E0D8]">
            <div>
              <h2 className="text-sm font-bold text-[#242522]">
                Weekly Faculty Availability Grid
              </h2>
              <p className="text-xs text-[#777872] mt-0.5">
                Click any slot to cycle: Available → Preferred → Unavailable
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={selectedFacultyId}
                onChange={(e) => setSelectedFacultyId(e.target.value)}
                className="neu-input px-3 py-2 text-xs text-[#242522]"
              >
                {data.faculty.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.employeeCode})
                  </option>
                ))}
              </select>
              <NeuButton variant="primary" onClick={handleSaveAvailability}>
                <Save className="w-3.5 h-3.5" />
                <span>Save Availability</span>
              </NeuButton>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="neu-table-head">
                  <th className="px-3.5 py-2.5 text-left font-semibold border-r border-[#E2E0D8]">
                    Period
                  </th>
                  {days.map((d) => (
                    <th key={d} className="px-3.5 py-2.5 text-center font-semibold">
                      {DAY_LABELS[d]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.timeSlots
                  .filter((t) => !t.isBreak)
                  .map((slot) => (
                    <tr key={slot.id} className="border-b border-[#E2E0D8] last:border-b-0">
                      <td className="px-3.5 py-2.5 border-r border-[#E2E0D8] font-medium text-[#242522]">
                        {slot.label}{' '}
                        <span className="font-mono text-[11px] text-[#777872]">
                          ({slot.startTime})
                        </span>
                      </td>
                      {days.map((d) => {
                        const status = localAvail[`${d}:${slot.periodNumber}`] ?? 'AVAILABLE';
                        return (
                          <td key={`${d}-${slot.periodNumber}`} className="p-1.5 text-center">
                            <button
                              type="button"
                              onClick={() => cycleAvailability(d, slot.periodNumber)}
                              className={`w-full py-2 px-2 rounded-[12px] text-[11px] font-semibold transition-all cursor-pointer ${
                                status === 'PREFERRED'
                                  ? 'neu-chip-selected'
                                  : status === 'UNAVAILABLE'
                                  ? 'bg-[#E99A96]/65 border border-[#E99A96] text-[#242522] shadow-[var(--neu-shadow-subtle)]'
                                  : 'neu-surface-sm !bg-[#E4F4EE]/70 text-[#242522]'
                              }`}
                            >
                              {status}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </NeuCard>
      )}

      {section === 'faculty-workload' && (
        <NeuCard padding="none" className="overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E0D8]">
            <h2 className="text-sm font-bold text-[#242522]">
              Faculty Workload & Capacity Ledger
            </h2>
            <p className="text-xs text-[#777872] mt-0.5">
              Calculated across all departments from active timetable version v
              {data.selectedVersion?.versionNumber ?? 1}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="neu-table-head">
                <tr>
                  <th className="px-4 py-3 font-semibold">Faculty</th>
                  <th className="px-4 py-3 font-semibold">Department</th>
                  <th className="px-4 py-3 font-semibold text-right">Max Weekly</th>
                  <th className="px-4 py-3 font-semibold text-right">Assigned</th>
                  <th className="px-4 py-3 font-semibold text-right">Remaining</th>
                  <th className="px-4 py-3 font-semibold">Utilization</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E0D8]">
                {data.faculty.map((f) => {
                  const assigned = data.sessions
                    .filter((s) => s.facultyId === f.id)
                    .reduce((sum, s) => sum + s.duration, 0);
                  const remaining = Math.max(0, f.maxWeeklyPeriods - assigned);
                  const pct =
                    f.maxWeeklyPeriods > 0
                      ? Math.round((assigned / f.maxWeeklyPeriods) * 100)
                      : 0;
                  return (
                    <tr key={f.id} className="hover:bg-[#ECEAE3]/45 transition-colors">
                      <td className="px-4 py-3 font-semibold text-[#242522]">
                        {f.name}{' '}
                        <span className="font-mono text-[11px] font-normal text-[#777872]">
                          · {f.employeeCode}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[#777872]">
                        {deptMap.get(f.departmentId)?.code}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#242522]">
                        {f.maxWeeklyPeriods}p
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-[#242522]">
                        {assigned}p
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#777872]">
                        {remaining}p
                      </td>
                      <td className="px-4 py-3 w-56">
                        <div className="flex items-center gap-2.5">
                          <NeuProgress
                            value={pct}
                            tone={pct > 100 ? 'error' : pct >= 85 ? 'warning' : 'mint'}
                            className="flex-1"
                          />
                          <span className="font-mono tabular-nums w-10 text-right text-[#242522] font-semibold">
                            {pct}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </NeuCard>
      )}
    </div>
  );
}
