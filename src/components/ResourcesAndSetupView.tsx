import { useState } from 'react';
import { Calendar, DoorOpen, Layers, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { BootstrapData, RoomType } from '../types/campus.ts';
import {
  NeuAlert,
  NeuButton,
  NeuCard,
  NeuEmptyState,
  NeuPagination,
} from './ui/NeuPrimitives.tsx';

interface ResourcesAndSetupViewProps {
  section: 'rooms' | 'calendar' | 'assignments';
  data: BootstrapData;
  onRefresh: () => Promise<void>;
}

const ASSIGNMENT_PAGE_SIZE = 20;

export function ResourcesAndSetupView({
  section,
  data,
  onRefresh,
}: ResourcesAndSetupViewProps) {
  const [error, setError] = useState<string | null>(null);
  const [assignPage, setAssignPage] = useState(1);

  const [roomCode, setRoomCode] = useState('');
  const [roomName, setRoomName] = useState('');
  const [roomBuilding, setRoomBuilding] = useState('Main Academic Block');
  const [roomType, setRoomType] = useState<RoomType>('CLASSROOM');
  const [roomCapacity, setRoomCapacity] = useState(60);
  const [roomEquip, setRoomEquip] = useState('Projector');
  const [roomDeptId, setRoomDeptId] = useState<string>('');

  const [excDate, setExcDate] = useState('2027-01-20');
  const [excTitle, setExcTitle] = useState('');
  const [excType, setExcType] = useState<'HOLIDAY' | 'EXAM' | 'SPECIAL_WORKING_DAY' | 'EVENT'>(
    'HOLIDAY'
  );
  const [excNotes, setExcNotes] = useState('');

  const [caGroupId, setCaGroupId] = useState(data.studentGroups[0]?.id ?? '');
  const [caSubjectId, setCaSubjectId] = useState(data.subjects[0]?.id ?? '');
  const [caFacultyId, setCaFacultyId] = useState(data.faculty[0]?.id ?? '');
  const [caPeriods, setCaPeriods] = useState(4);
  const [caPattern, setCaPattern] = useState('1,1,1,1');
  const [caRoomType, setCaRoomType] = useState<RoomType>('CLASSROOM');

  const deptMap = new Map(data.departments.map((d) => [d.id, d]));
  const groupMap = new Map(data.studentGroups.map((g) => [g.id, g]));
  const subjMap = new Map(data.subjects.map((s) => [s.id, s]));
  const facMap = new Map(data.faculty.map((f) => [f.id, f]));

  const runAction = async (fn: () => Promise<void>) => {
    setError(null);
    try {
      await fn();
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const totalAssignPages = Math.max(
    1,
    Math.ceil(data.courseAssignments.length / ASSIGNMENT_PAGE_SIZE)
  );
  const safeAssignPage = Math.min(assignPage, totalAssignPages);
  const pagedAssignments = data.courseAssignments.slice(
    (safeAssignPage - 1) * ASSIGNMENT_PAGE_SIZE,
    safeAssignPage * ASSIGNMENT_PAGE_SIZE
  );

  return (
    <div className="space-y-6">
      {error && (
        <NeuAlert tone="error" onDismiss={() => setError(null)}>
          {error}
        </NeuAlert>
      )}

      {section === 'rooms' && (
        <>
          <NeuCard>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiFetch('/rooms', {
                    method: 'POST',
                    body: JSON.stringify({
                      code: roomCode,
                      name: roomName,
                      building: roomBuilding,
                      roomType,
                      capacity: roomCapacity,
                      equipment: roomEquip
                        .split(',')
                        .map((x) => x.trim())
                        .filter(Boolean),
                      departmentId: roomDeptId || null,
                    }),
                  });
                  setRoomCode('');
                  setRoomName('');
                });
              }}
              className="space-y-4"
            >
              <h2 className="text-sm font-bold text-[#242522]">Add Classroom or Laboratory</h2>
              <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 text-xs">
                <input
                  required
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value)}
                  placeholder="Code (CR-11)"
                  className="neu-input px-3.5 py-2 text-xs text-[#242522]"
                />
                <input
                  required
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  placeholder="Room Name"
                  className="neu-input px-3.5 py-2 text-xs text-[#242522] sm:col-span-2"
                />
                <select
                  value={roomType}
                  onChange={(e) => setRoomType(e.target.value as RoomType)}
                  className="neu-input px-3 py-2 text-xs text-[#242522]"
                >
                  <option value="CLASSROOM">CLASSROOM</option>
                  <option value="COMPUTER_LAB">COMPUTER_LAB</option>
                  <option value="SPECIALIZED_LAB">SPECIALIZED_LAB</option>
                  <option value="SEMINAR_ROOM">SEMINAR_ROOM</option>
                </select>
                <input
                  type="number"
                  min={10}
                  max={300}
                  value={roomCapacity}
                  onChange={(e) => setRoomCapacity(Number(e.target.value))}
                  placeholder="Capacity"
                  className="neu-input px-3.5 py-2 text-xs text-[#242522] font-mono tabular-nums"
                />
                <select
                  value={roomDeptId}
                  onChange={(e) => setRoomDeptId(e.target.value)}
                  className="neu-input px-3 py-2 text-xs text-[#242522]"
                >
                  <option value="">Shared College-Wide</option>
                  {data.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <input
                  value={roomBuilding}
                  onChange={(e) => setRoomBuilding(e.target.value)}
                  placeholder="Building"
                  className="neu-input px-3.5 py-2 text-xs text-[#242522]"
                />
                <input
                  value={roomEquip}
                  onChange={(e) => setRoomEquip(e.target.value)}
                  placeholder="Equipment (comma-separated)"
                  className="neu-input px-3.5 py-2 text-xs text-[#242522]"
                />
              </div>
              <NeuButton type="submit" variant="primary">
                <Plus className="w-3.5 h-3.5" />
                <span>Add Resource</span>
              </NeuButton>
            </form>
          </NeuCard>

          <NeuCard padding="none" className="overflow-hidden">
            {data.rooms.length === 0 ? (
              <NeuEmptyState
                icon={<DoorOpen className="w-5 h-5" />}
                title="No classrooms or labs"
                description="Add a classroom or computer lab above to unlock solver room allocation."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="neu-table-head">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Room Code</th>
                      <th className="px-4 py-3 font-semibold">Name & Building</th>
                      <th className="px-4 py-3 font-semibold">Type</th>
                      <th className="px-4 py-3 font-semibold">Equipment</th>
                      <th className="px-4 py-3 font-semibold">Association</th>
                      <th className="px-4 py-3 font-semibold text-right">Capacity</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E0D8]">
                    {data.rooms.map((r) => (
                      <tr key={r.id} className="hover:bg-[#ECEAE3]/45 transition-colors">
                        <td className="px-4 py-3 font-mono font-bold text-[#242522]">{r.code}</td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-[#242522]">{r.name}</div>
                          <div className="text-[11px] text-[#777872]">{r.building}</div>
                        </td>
                        <td className="px-4 py-3 font-mono text-[#777872]">{r.roomType}</td>
                        <td className="px-4 py-3 text-[#777872]">
                          {r.equipment.join(', ') || 'Standard'}
                        </td>
                        <td className="px-4 py-3 text-[#777872]">
                          {r.departmentId ? deptMap.get(r.departmentId)?.code : 'Shared'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#242522]">
                          {r.capacity}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              void runAction(() =>
                                apiFetch(`/rooms/${r.id}`, { method: 'DELETE' })
                              )
                            }
                            className="p-1.5 rounded-[10px] text-[#777872] hover:bg-[#E99A96]/40 hover:text-[#242522] cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </NeuCard>
        </>
      )}

      {section === 'calendar' && (
        <>
          <NeuCard>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiFetch('/calendar-exceptions', {
                    method: 'POST',
                    body: JSON.stringify({
                      termId: data.activeTerm.id,
                      date: excDate,
                      title: excTitle,
                      exceptionType: excType,
                      affectsAll: true,
                      notes: excNotes,
                    }),
                  });
                  setExcTitle('');
                  setExcNotes('');
                });
              }}
              className="space-y-4"
            >
              <h2 className="text-sm font-bold text-[#242522]">
                Add Academic Calendar Exception (Holiday, Exam, Event)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                <input
                  required
                  type="date"
                  value={excDate}
                  onChange={(e) => setExcDate(e.target.value)}
                  className="neu-input px-3.5 py-2 text-xs text-[#242522] font-mono tabular-nums"
                />
                <input
                  required
                  value={excTitle}
                  onChange={(e) => setExcTitle(e.target.value)}
                  placeholder="Event / Holiday Title"
                  className="neu-input px-3.5 py-2 text-xs text-[#242522]"
                />
                <select
                  value={excType}
                  onChange={(e) =>
                    setExcType(
                      e.target.value as 'HOLIDAY' | 'EXAM' | 'SPECIAL_WORKING_DAY' | 'EVENT'
                    )
                  }
                  className="neu-input px-3 py-2 text-xs text-[#242522]"
                >
                  <option value="HOLIDAY">HOLIDAY</option>
                  <option value="EXAM">EXAM</option>
                  <option value="EVENT">EVENT</option>
                  <option value="SPECIAL_WORKING_DAY">SPECIAL_WORKING_DAY</option>
                </select>
                <input
                  value={excNotes}
                  onChange={(e) => setExcNotes(e.target.value)}
                  placeholder="Notes"
                  className="neu-input px-3.5 py-2 text-xs text-[#242522]"
                />
              </div>
              <NeuButton type="submit" variant="primary">
                <Plus className="w-3.5 h-3.5" />
                <span>Add Calendar Exception</span>
              </NeuButton>
            </form>
          </NeuCard>

          <NeuCard padding="none" className="overflow-hidden">
            {data.calendarExceptions.length === 0 ? (
              <NeuEmptyState
                icon={<Calendar className="w-5 h-5" />}
                title="No calendar exceptions recorded"
                description="Add holidays, exam dates, or campus events above."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="neu-table-head">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Date</th>
                      <th className="px-4 py-3 font-semibold">Type</th>
                      <th className="px-4 py-3 font-semibold">Title</th>
                      <th className="px-4 py-3 font-semibold">Notes</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E0D8]">
                    {data.calendarExceptions.map((ce) => (
                      <tr key={ce.id} className="hover:bg-[#ECEAE3]/45 transition-colors">
                        <td className="px-4 py-3 font-mono tabular-nums font-bold text-[#242522]">
                          {ce.date}
                        </td>
                        <td className="px-4 py-3 font-mono text-[#777872]">{ce.exceptionType}</td>
                        <td className="px-4 py-3 font-medium text-[#242522]">{ce.title}</td>
                        <td className="px-4 py-3 text-[#777872]">{ce.notes || '—'}</td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              void runAction(() =>
                                apiFetch(`/calendar-exceptions/${ce.id}`, { method: 'DELETE' })
                              )
                            }
                            className="p-1.5 rounded-[10px] text-[#777872] hover:bg-[#E99A96]/40 hover:text-[#242522] cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </NeuCard>
        </>
      )}

      {section === 'assignments' && (
        <>
          <NeuCard>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const pat = caPattern
                  .split(',')
                  .map((n) => Number(n.trim()))
                  .filter((n) => Number.isFinite(n) && n > 0);
                void runAction(() =>
                  apiFetch('/course-assignments', {
                    method: 'POST',
                    body: JSON.stringify({
                      termId: data.activeTerm.id,
                      studentGroupId: caGroupId,
                      subjectId: caSubjectId,
                      facultyId: caFacultyId,
                      periodsPerWeek: caPeriods,
                      sessionPattern: pat,
                      preferredRoomType: caRoomType,
                    }),
                  })
                );
              }}
              className="space-y-4"
            >
              <div>
                <h2 className="text-sm font-bold text-[#242522]">Add Weekly Course Assignment</h2>
                <p className="text-xs text-[#777872] mt-1">
                  Session pattern durations (e.g., 2,2 for two 2-period labs or 1,1,1,1 for
                  lectures) must equal weekly periods.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 text-xs">
                <select
                  value={caGroupId}
                  onChange={(e) => setCaGroupId(e.target.value)}
                  className="neu-input px-3 py-2 text-xs text-[#242522]"
                >
                  {data.studentGroups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
                <select
                  value={caSubjectId}
                  onChange={(e) => setCaSubjectId(e.target.value)}
                  className="neu-input px-3 py-2 text-xs text-[#242522]"
                >
                  {data.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
                <select
                  value={caFacultyId}
                  onChange={(e) => setCaFacultyId(e.target.value)}
                  className="neu-input px-3 py-2 text-xs text-[#242522]"
                >
                  {data.faculty.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={caPeriods}
                  onChange={(e) => setCaPeriods(Number(e.target.value))}
                  placeholder="Periods/wk"
                  className="neu-input px-3.5 py-2 text-xs text-[#242522] font-mono tabular-nums"
                />
                <input
                  required
                  value={caPattern}
                  onChange={(e) => setCaPattern(e.target.value)}
                  placeholder="Pattern (1,1,1,1 or 2,2)"
                  className="neu-input px-3.5 py-2 text-xs text-[#242522] font-mono"
                />
                <select
                  value={caRoomType}
                  onChange={(e) => setCaRoomType(e.target.value as RoomType)}
                  className="neu-input px-3 py-2 text-xs text-[#242522]"
                >
                  <option value="CLASSROOM">CLASSROOM</option>
                  <option value="COMPUTER_LAB">COMPUTER_LAB</option>
                  <option value="SPECIALIZED_LAB">SPECIALIZED_LAB</option>
                  <option value="SEMINAR_ROOM">SEMINAR_ROOM</option>
                </select>
              </div>
              <NeuButton type="submit" variant="primary">
                <Plus className="w-3.5 h-3.5" />
                <span>Add Course Requirement</span>
              </NeuButton>
            </form>
          </NeuCard>

          <NeuCard padding="none" className="overflow-hidden">
            {data.courseAssignments.length === 0 ? (
              <NeuEmptyState
                icon={<Layers className="w-5 h-5" />}
                title="No course assignments yet"
                description="Map student sections to subjects and faculty above to feed the constraint solver."
              />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="neu-table-head">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Group</th>
                        <th className="px-4 py-3 font-semibold">Subject</th>
                        <th className="px-4 py-3 font-semibold">Assigned Faculty</th>
                        <th className="px-4 py-3 font-semibold">Pattern</th>
                        <th className="px-4 py-3 font-semibold">Room Type</th>
                        <th className="px-4 py-3 font-semibold text-right">Weekly Periods</th>
                        <th className="px-4 py-3 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E0D8]">
                      {pagedAssignments.map((ca) => (
                        <tr key={ca.id} className="hover:bg-[#ECEAE3]/45 transition-colors">
                          <td className="px-4 py-3 font-mono font-bold text-[#242522]">
                            {groupMap.get(ca.studentGroupId)?.name}
                          </td>
                          <td className="px-4 py-3 text-[#242522]">
                            {subjMap.get(ca.subjectId)?.code} · {subjMap.get(ca.subjectId)?.name}
                          </td>
                          <td className="px-4 py-3 text-[#777872]">
                            {facMap.get(ca.facultyId)?.name}
                          </td>
                          <td className="px-4 py-3 font-mono text-[#777872]">
                            [{ca.sessionPattern.join(', ')}]
                          </td>
                          <td className="px-4 py-3 font-mono text-[#777872]">
                            {ca.preferredRoomType}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-[#242522]">
                            {ca.periodsPerWeek}p
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(() =>
                                  apiFetch(`/course-assignments/${ca.id}`, { method: 'DELETE' })
                                )
                              }
                              className="p-1.5 rounded-[10px] text-[#777872] hover:bg-[#E99A96]/40 hover:text-[#242522] cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <NeuPagination
                  page={safeAssignPage}
                  totalPages={totalAssignPages}
                  onPageChange={setAssignPage}
                />
              </>
            )}
          </NeuCard>
        </>
      )}
    </div>
  );
}
