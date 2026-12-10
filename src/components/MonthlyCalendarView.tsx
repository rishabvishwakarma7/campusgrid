import { useMemo, useState } from 'react';
import { CalendarDays, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { BootstrapData } from '../types/campus.ts';
import { NeuButton, NeuCard } from './ui/NeuPrimitives.tsx';

interface MonthlyCalendarViewProps {
  data: BootstrapData;
  onRefresh: () => Promise<void>;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function getMonthDays(year: number, monthIndex0: number) {
  const firstDay = new Date(year, monthIndex0, 1);
  const lastDay = new Date(year, monthIndex0 + 1, 0);
  const leadingBlanks = (firstDay.getDay() + 6) % 7;
  const days: Array<{ dateStr: string; dayNum: number; weekdayIso: number } | null> = [];

  for (let i = 0; i < leadingBlanks; i++) days.push(null);
  for (let d = 1; d <= lastDay.getDate(); d++) {
    const dt = new Date(year, monthIndex0, d);
    const jsDay = dt.getDay();
    const weekdayIso = jsDay === 0 ? 7 : jsDay;
    const mm = String(monthIndex0 + 1).padStart(2, '0');
    const dd = String(d).padStart(2, '0');
    days.push({ dateStr: `${year}-${mm}-${dd}`, dayNum: d, weekdayIso });
  }
  return days;
}

export function MonthlyCalendarView({ data, onRefresh }: MonthlyCalendarViewProps) {
  const [year, setYear] = useState(2027);
  const [month, setMonth] = useState(0);
  const [selectedGroupId, setSelectedGroupId] = useState<string>('ALL');
  const [selectedDate, setSelectedDate] = useState<string>('2027-01-15');

  const [overrideType, setOverrideType] = useState<
    'CANCEL' | 'SUBSTITUTE_FACULTY' | 'CHANGE_ROOM' | 'EXTRA_SESSION'
  >('SUBSTITUTE_FACULTY');
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideFacultyId, setOverrideFacultyId] = useState(data.faculty[0]?.id ?? '');
  const [overrideRoomId, setOverrideRoomId] = useState(data.rooms[0]?.id ?? '');
  const [overridePeriod, setOverridePeriod] = useState(1);

  const cells = useMemo(() => getMonthDays(year, month), [year, month]);
  const exceptionMap = useMemo(() => {
    const map = new Map<string, typeof data.calendarExceptions>();
    for (const ex of data.calendarExceptions) {
      map.set(ex.date, [...(map.get(ex.date) ?? []), ex]);
    }
    return map;
  }, [data.calendarExceptions]);

  const overrideMap = useMemo(() => {
    const map = new Map<string, typeof data.dateSpecificOverrides>();
    for (const ov of data.dateSpecificOverrides) {
      map.set(ov.date, [...(map.get(ov.date) ?? []), ov]);
    }
    return map;
  }, [data.dateSpecificOverrides]);

  const subjectMap = new Map(data.subjects.map((s) => [s.id, s]));
  const facultyMap = new Map(data.faculty.map((f) => [f.id, f]));
  const roomMap = new Map(data.rooms.map((r) => [r.id, r]));
  const groupMap = new Map(data.studentGroups.map((g) => [g.id, g]));

  const selectedCellObj = cells.find((c) => c?.dateStr === selectedDate);
  const selectedDaySessions = useMemo(() => {
    if (!selectedCellObj) return [];
    const exs = exceptionMap.get(selectedDate) ?? [];
    if (exs.some((e) => e.exceptionType === 'HOLIDAY' && e.affectsAll)) {
      return [];
    }
    if (!data.activeTerm.workingDays.includes(selectedCellObj.weekdayIso)) {
      const specialWorking = exs.some((e) => e.exceptionType === 'SPECIAL_WORKING_DAY');
      if (!specialWorking) return [];
    }
    return data.sessions
      .filter((s) => {
        if (s.dayOfWeek !== selectedCellObj.weekdayIso) return false;
        if (selectedGroupId !== 'ALL' && s.studentGroupId !== selectedGroupId) return false;
        return true;
      })
      .sort((a, b) => a.startPeriod - b.startPeriod);
  }, [
    selectedCellObj,
    selectedDate,
    selectedGroupId,
    data.sessions,
    data.activeTerm.workingDays,
    exceptionMap,
  ]);

  const handleAddOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data.selectedVersion || !overrideReason.trim()) return;
    await apiFetch(`/timetables/${data.selectedVersion.id}/overrides`, {
      method: 'POST',
      body: JSON.stringify({
        date: selectedDate,
        overrideType,
        facultyId: overrideType === 'SUBSTITUTE_FACULTY' ? overrideFacultyId : null,
        roomId: overrideType === 'CHANGE_ROOM' ? overrideRoomId : null,
        studentGroupId: selectedGroupId !== 'ALL' ? selectedGroupId : data.studentGroups[0]?.id,
        startPeriod: overridePeriod,
        duration: 1,
        reason: overrideReason,
      }),
    });
    setOverrideReason('');
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <NeuCard padding="sm" className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[14px] bg-[#9BECCE] text-[#242522] flex items-center justify-center shadow-[var(--neu-shadow-mint)] shrink-0">
            <CalendarDays className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#242522]">
              Monthly Timetable Projection — {MONTH_NAMES[month]} {year}
            </h2>
            <p className="text-xs text-[#777872] mt-0.5">
              Weekly pattern v{data.selectedVersion?.versionNumber ?? 1} projected onto calendar
              dates · Holidays never auto-shift classes
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="neu-input px-3 py-1.5 text-xs text-[#242522]"
          >
            {MONTH_NAMES.map((m, idx) => (
              <option key={m} value={idx}>
                {m}
              </option>
            ))}
          </select>
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="neu-input px-3 py-1.5 text-xs text-[#242522] font-mono tabular-nums"
          >
            <option value={2026}>2026</option>
            <option value={2027}>2027</option>
          </select>
          <select
            value={selectedGroupId}
            onChange={(e) => setSelectedGroupId(e.target.value)}
            className="neu-input px-3 py-1.5 text-xs text-[#242522]"
          >
            <option value="ALL">All Sections (College-Wide)</option>
            {data.studentGroups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>
      </NeuCard>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Monthly Calendar Matrix */}
        <NeuCard padding="none" className="xl:col-span-2 overflow-hidden">
          <div className="grid grid-cols-7 neu-table-head text-xs font-bold text-center py-3">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {cells.map((cell, idx) => {
              if (!cell) {
                return (
                  <div
                    key={`blank-${idx}`}
                    className="min-h-[96px] bg-[#ECEAE3]/50 border-b border-r border-[#E2E0D8]"
                  />
                );
              }
              const exs = exceptionMap.get(cell.dateStr) ?? [];
              const ovs = overrideMap.get(cell.dateStr) ?? [];
              const isHoliday = exs.some((e) => e.exceptionType === 'HOLIDAY' && e.affectsAll);
              const isWorkingDay =
                data.activeTerm.workingDays.includes(cell.weekdayIso) ||
                exs.some((e) => e.exceptionType === 'SPECIAL_WORKING_DAY');
              const projectedCount =
                isHoliday || !isWorkingDay
                  ? 0
                  : data.sessions.filter(
                      (s) =>
                        s.dayOfWeek === cell.weekdayIso &&
                        (selectedGroupId === 'ALL' || s.studentGroupId === selectedGroupId)
                    ).length;

              const isSelected = selectedDate === cell.dateStr;

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => setSelectedDate(cell.dateStr)}
                  className={`min-h-[96px] p-2.5 text-left border-b border-r border-[#E2E0D8] flex flex-col justify-between transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#9BECCE]/45 ring-2 ring-inset ring-[#80DDB9]'
                      : isHoliday
                      ? 'bg-[#E99A96]/30 hover:bg-[#E99A96]/45'
                      : !isWorkingDay
                      ? 'bg-[#ECEAE3]/65 text-[#777872]'
                      : 'bg-[#F8F7F2] hover:bg-[#ECEAE3]/50'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="text-xs font-mono tabular-nums font-bold text-[#242522]">
                      {cell.dayNum}
                    </span>
                    {projectedCount > 0 && (
                      <span className="text-[10px] font-mono tabular-nums text-[#242522] bg-[#E4F4EE] px-1.5 py-0.5 rounded-full font-semibold">
                        {projectedCount} cls
                      </span>
                    )}
                  </div>

                  <div className="space-y-1 w-full">
                    {exs.map((ex) => (
                      <div
                        key={ex.id}
                        className="text-[10px] font-semibold truncate text-[#242522]"
                      >
                        {ex.exceptionType}: {ex.title}
                      </div>
                    ))}
                    {ovs.length > 0 && (
                      <div className="text-[10px] font-mono text-[#777872]">
                        {ovs.length} override(s)
                      </div>
                    )}
                    {isHoliday && (
                      <div className="text-[10px] font-medium text-[#242522]">
                        Classes suspended
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </NeuCard>

        {/* Selected Date Projection & Date-Specific Overrides */}
        <NeuCard className="space-y-4">
          <div className="pb-3 border-b border-[#E2E0D8]">
            <div className="text-xs font-mono text-[#777872]">{selectedDate}</div>
            <h3 className="text-sm font-bold text-[#242522] mt-0.5">
              Projected Daily Schedule & Overrides
            </h3>
          </div>

          <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
            {(exceptionMap.get(selectedDate) ?? []).map((ex) => (
              <div
                key={ex.id}
                className="p-3 rounded-[14px] bg-[#F3D98B]/50 border border-[#E2E0D8] text-xs text-[#242522]"
              >
                <div className="font-bold">
                  {ex.exceptionType}: {ex.title}
                </div>
                {ex.notes && <div className="text-[11px] mt-0.5 text-[#777872]">{ex.notes}</div>}
              </div>
            ))}

            {selectedDaySessions.length === 0 ? (
              <div className="text-xs text-[#777872] py-6 text-center rounded-[14px] neu-inset">
                No regular classes projected on this date.
              </div>
            ) : (
              selectedDaySessions.map((s, idx) => (
                <NeuCard
                  key={`${s.id ?? idx}`}
                  variant="subtle"
                  padding="sm"
                  className="!p-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#242522] truncate">
                      P{s.startPeriod}
                      {s.duration > 1 ? `–P${s.startPeriod + s.duration - 1}` : ''} ·{' '}
                      {subjectMap.get(s.subjectId)?.code} ({groupMap.get(s.studentGroupId)?.name})
                    </div>
                    <div className="text-[11px] text-[#777872] truncate mt-0.5">
                      {facultyMap.get(s.facultyId)?.name} · {roomMap.get(s.roomId)?.code}
                    </div>
                  </div>
                </NeuCard>
              ))
            )}
          </div>

          {(overrideMap.get(selectedDate) ?? []).length > 0 && (
            <div className="pt-3 border-t border-[#E2E0D8] space-y-2">
              <div className="text-xs font-bold text-[#242522]">Active Overrides</div>
              {(overrideMap.get(selectedDate) ?? []).map((ov) => (
                <div
                  key={ov.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-[14px] neu-inset text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#242522]">
                      {ov.overrideType} (P{ov.startPeriod})
                    </div>
                    <div className="text-[11px] text-[#777872] truncate">{ov.reason}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void apiFetch(`/overrides/${ov.id}`, { method: 'DELETE' }).then(onRefresh)
                    }
                    className="p-1.5 rounded-[10px] text-[#777872] hover:bg-[#E99A96]/40 hover:text-[#242522] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <form
            onSubmit={handleAddOverride}
            className="pt-3 border-t border-[#E2E0D8] space-y-2.5 text-xs"
          >
            <div className="font-bold text-[#242522]">Add Date-Specific Override</div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={overrideType}
                onChange={(e) =>
                  setOverrideType(
                    e.target.value as
                      | 'CANCEL'
                      | 'SUBSTITUTE_FACULTY'
                      | 'CHANGE_ROOM'
                      | 'EXTRA_SESSION'
                  )
                }
                className="neu-input px-2.5 py-2 text-xs text-[#242522]"
              >
                <option value="SUBSTITUTE_FACULTY">Substitute Faculty</option>
                <option value="CHANGE_ROOM">Change Room</option>
                <option value="CANCEL">Cancel Session</option>
                <option value="EXTRA_SESSION">Extra Session</option>
              </select>
              <select
                value={overridePeriod}
                onChange={(e) => setOverridePeriod(Number(e.target.value))}
                className="neu-input px-2.5 py-2 text-xs text-[#242522]"
              >
                {data.timeSlots
                  .filter((t) => !t.isBreak)
                  .map((t) => (
                    <option key={t.id} value={t.periodNumber}>
                      {t.label}
                    </option>
                  ))}
              </select>
            </div>
            {overrideType === 'SUBSTITUTE_FACULTY' && (
              <select
                value={overrideFacultyId}
                onChange={(e) => setOverrideFacultyId(e.target.value)}
                className="w-full neu-input px-2.5 py-2 text-xs text-[#242522]"
              >
                {data.faculty.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            )}
            {overrideType === 'CHANGE_ROOM' && (
              <select
                value={overrideRoomId}
                onChange={(e) => setOverrideRoomId(e.target.value)}
                className="w-full neu-input px-2.5 py-2 text-xs text-[#242522]"
              >
                {data.rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code}
                  </option>
                ))}
              </select>
            )}
            <input
              required
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="Reason (e.g. Guest lecture / Lab maintenance)"
              className="w-full neu-input px-3 py-2 text-xs text-[#242522]"
            />
            <NeuButton type="submit" variant="primary" className="w-full">
              <Plus className="w-3.5 h-3.5" />
              <span>Record Override for {selectedDate}</span>
            </NeuButton>
          </form>
        </NeuCard>
      </div>
    </div>
  );
}
