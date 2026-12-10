import { useState } from 'react';
import { BookOpen, Building2, Layers, Plus, Trash2, Users } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { BootstrapData, RoomType, SessionType } from '../types/campus.ts';
import {
  NeuAlert,
  NeuButton,
  NeuCard,
  NeuEmptyState,
} from './ui/NeuPrimitives.tsx';

interface AcademicManagementViewProps {
  section: 'departments' | 'programs' | 'groups' | 'subjects';
  data: BootstrapData;
  onRefresh: () => Promise<void>;
}

export function AcademicManagementView({
  section,
  data,
  onRefresh,
}: AcademicManagementViewProps) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [deptCode, setDeptCode] = useState('');
  const [deptName, setDeptName] = useState('');
  const [deptHead, setDeptHead] = useState('');

  const [progDeptId, setProgDeptId] = useState(data.departments[0]?.id ?? '');
  const [progCode, setProgCode] = useState('');
  const [progName, setProgName] = useState('');
  const [progLevel, setProgLevel] = useState('Undergraduate');

  const [grpDeptId, setGrpDeptId] = useState(data.departments[0]?.id ?? '');
  const [grpProgId, setGrpProgId] = useState(data.programs[0]?.id ?? '');
  const [grpSemester, setGrpSemester] = useState(5);
  const [grpSection, setGrpSection] = useState('B');
  const [grpName, setGrpName] = useState('');
  const [grpStrength, setGrpStrength] = useState(55);

  const [subDeptId, setSubDeptId] = useState(data.departments[0]?.id ?? '');
  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [subType, setSubType] = useState<SessionType>('THEORY');
  const [subHours, setSubHours] = useState(4);
  const [subRoomType, setSubRoomType] = useState<RoomType>('CLASSROOM');
  const [subEquip, setSubEquip] = useState('');

  const deptMap = new Map(data.departments.map((d) => [d.id, d]));
  const progMap = new Map(data.programs.map((p) => [p.id, p]));

  const runAction = async (fn: () => Promise<void>) => {
    setError(null);
    setBusy(true);
    try {
      await fn();
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <NeuAlert tone="error" onDismiss={() => setError(null)}>
          {error}
        </NeuAlert>
      )}

      {section === 'departments' && (
        <>
          <NeuCard>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiFetch('/departments', {
                    method: 'POST',
                    body: JSON.stringify({ code: deptCode, name: deptName, headName: deptHead }),
                  });
                  setDeptCode('');
                  setDeptName('');
                  setDeptHead('');
                });
              }}
              className="space-y-4"
            >
              <h2 className="text-sm font-bold text-[#242522]">Add Academic Department</h2>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                <input
                  required
                  value={deptCode}
                  onChange={(e) => setDeptCode(e.target.value)}
                  placeholder="Code (e.g. AIML)"
                  className="neu-input px-3.5 py-2 text-xs text-[#242522]"
                />
                <input
                  required
                  value={deptName}
                  onChange={(e) => setDeptName(e.target.value)}
                  placeholder="Department Name"
                  className="neu-input px-3.5 py-2 text-xs text-[#242522] sm:col-span-2"
                />
                <input
                  value={deptHead}
                  onChange={(e) => setDeptHead(e.target.value)}
                  placeholder="Head of Department"
                  className="neu-input px-3.5 py-2 text-xs text-[#242522]"
                />
              </div>
              <NeuButton type="submit" variant="primary" disabled={busy}>
                <Plus className="w-3.5 h-3.5" />
                <span>Create Department</span>
              </NeuButton>
            </form>
          </NeuCard>

          <NeuCard padding="none" className="overflow-hidden">
            {data.departments.length === 0 ? (
              <NeuEmptyState
                icon={<Building2 className="w-5 h-5" />}
                title="No departments configured"
                description="Add an academic department above to begin assigning programs and faculty."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="neu-table-head">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Code</th>
                      <th className="px-4 py-3 font-semibold">Department Name</th>
                      <th className="px-4 py-3 font-semibold">Head</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E0D8]">
                    {data.departments.map((d) => (
                      <tr key={d.id} className="hover:bg-[#ECEAE3]/45 transition-colors">
                        <td className="px-4 py-3 font-mono font-bold text-[#242522]">{d.code}</td>
                        <td className="px-4 py-3 text-[#242522] font-medium">{d.name}</td>
                        <td className="px-4 py-3 text-[#777872]">{d.headName || '—'}</td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              void runAction(() =>
                                apiFetch(`/departments/${d.id}`, { method: 'DELETE' })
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

      {section === 'programs' && (
        <>
          <NeuCard>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiFetch('/programs', {
                    method: 'POST',
                    body: JSON.stringify({
                      departmentId: progDeptId,
                      code: progCode,
                      name: progName,
                      degreeLevel: progLevel,
                    }),
                  });
                  setProgCode('');
                  setProgName('');
                });
              }}
              className="space-y-4"
            >
              <h2 className="text-sm font-bold text-[#242522]">Add Academic Program</h2>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                <select
                  value={progDeptId}
                  onChange={(e) => setProgDeptId(e.target.value)}
                  className="neu-input px-3 py-2 text-xs text-[#242522]"
                >
                  {data.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
                <input
                  required
                  value={progCode}
                  onChange={(e) => setProgCode(e.target.value)}
                  placeholder="Code (e.g. MTECH-CS)"
                  className="neu-input px-3.5 py-2 text-xs text-[#242522]"
                />
                <input
                  required
                  value={progName}
                  onChange={(e) => setProgName(e.target.value)}
                  placeholder="Program Name"
                  className="neu-input px-3.5 py-2 text-xs text-[#242522]"
                />
                <select
                  value={progLevel}
                  onChange={(e) => setProgLevel(e.target.value)}
                  className="neu-input px-3 py-2 text-xs text-[#242522]"
                >
                  <option value="Undergraduate">Undergraduate</option>
                  <option value="Postgraduate">Postgraduate</option>
                  <option value="Diploma">Diploma</option>
                </select>
              </div>
              <NeuButton type="submit" variant="primary" disabled={busy}>
                <Plus className="w-3.5 h-3.5" />
                <span>Create Program</span>
              </NeuButton>
            </form>
          </NeuCard>

          <NeuCard padding="none" className="overflow-hidden">
            {data.programs.length === 0 ? (
              <NeuEmptyState
                icon={<Layers className="w-5 h-5" />}
                title="No academic programs"
                description="Create a degree program above to organize student batches."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="neu-table-head">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Code</th>
                      <th className="px-4 py-3 font-semibold">Program</th>
                      <th className="px-4 py-3 font-semibold">Department</th>
                      <th className="px-4 py-3 font-semibold">Degree</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E0D8]">
                    {data.programs.map((p) => (
                      <tr key={p.id} className="hover:bg-[#ECEAE3]/45 transition-colors">
                        <td className="px-4 py-3 font-mono font-bold text-[#242522]">{p.code}</td>
                        <td className="px-4 py-3 text-[#242522] font-medium">{p.name}</td>
                        <td className="px-4 py-3 text-[#777872]">
                          {deptMap.get(p.departmentId)?.code}
                        </td>
                        <td className="px-4 py-3 text-[#777872]">{p.degreeLevel}</td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              void runAction(() =>
                                apiFetch(`/programs/${p.id}`, { method: 'DELETE' })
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

      {section === 'groups' && (
        <>
          <NeuCard>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiFetch('/student-groups', {
                    method: 'POST',
                    body: JSON.stringify({
                      departmentId: grpDeptId,
                      programId: grpProgId,
                      termId: data.activeTerm.id,
                      semester: grpSemester,
                      section: grpSection,
                      name: grpName,
                      studentCount: grpStrength,
                    }),
                  });
                  setGrpName('');
                });
              }}
              className="space-y-4"
            >
              <h2 className="text-sm font-bold text-[#242522]">
                Add Semester & Student Section
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 text-xs">
                <select
                  value={grpDeptId}
                  onChange={(e) => setGrpDeptId(e.target.value)}
                  className="neu-input px-3 py-2 text-xs text-[#242522]"
                >
                  {data.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code}
                    </option>
                  ))}
                </select>
                <select
                  value={grpProgId}
                  onChange={(e) => setGrpProgId(e.target.value)}
                  className="neu-input px-3 py-2 text-xs text-[#242522]"
                >
                  {data.programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code}
                    </option>
                  ))}
                </select>
                <select
                  value={grpSemester}
                  onChange={(e) => setGrpSemester(Number(e.target.value))}
                  className="neu-input px-3 py-2 text-xs text-[#242522] font-mono tabular-nums"
                >
                  <option value={3}>3rd Sem (3)</option>
                  <option value={5}>5th Sem (5)</option>
                </select>
                <input
                  required
                  value={grpSection}
                  onChange={(e) => setGrpSection(e.target.value)}
                  placeholder="Section (A/B/C/D)"
                  className="neu-input px-3.5 py-2 text-xs text-[#242522]"
                />
                <input
                  required
                  value={grpName}
                  onChange={(e) => setGrpName(e.target.value)}
                  placeholder="Group ID (e.g. AL-III(A) or CY-V A)"
                  className="neu-input px-3.5 py-2 text-xs text-[#242522]"
                />
                <input
                  type="number"
                  min={5}
                  max={200}
                  value={grpStrength}
                  onChange={(e) => setGrpStrength(Number(e.target.value))}
                  placeholder="Strength"
                  className="neu-input px-3.5 py-2 text-xs text-[#242522] font-mono tabular-nums"
                />
              </div>
              <NeuButton type="submit" variant="primary" disabled={busy}>
                <Plus className="w-3.5 h-3.5" />
                <span>Add Student Group</span>
              </NeuButton>
            </form>
          </NeuCard>

          <NeuCard padding="none" className="overflow-hidden">
            {data.studentGroups.length === 0 ? (
              <NeuEmptyState
                icon={<Users className="w-5 h-5" />}
                title="No student sections"
                description="Add a 3rd or 5th semester student section above."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="neu-table-head">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Group Identity</th>
                      <th className="px-4 py-3 font-semibold">Department</th>
                      <th className="px-4 py-3 font-semibold">Program</th>
                      <th className="px-4 py-3 font-semibold">Semester</th>
                      <th className="px-4 py-3 font-semibold">Section</th>
                      <th className="px-4 py-3 font-semibold text-right">Strength</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E0D8]">
                    {data.studentGroups.map((g) => (
                      <tr key={g.id} className="hover:bg-[#ECEAE3]/45 transition-colors">
                        <td className="px-4 py-3 font-mono font-bold text-[#242522]">{g.name}</td>
                        <td className="px-4 py-3 text-[#242522]">
                          {deptMap.get(g.departmentId)?.code}
                        </td>
                        <td className="px-4 py-3 text-[#777872]">
                          {progMap.get(g.programId)?.code}
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-[#242522]">
                          Sem {g.semester}
                        </td>
                        <td className="px-4 py-3 font-mono text-[#777872]">{g.section}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#242522]">
                          {g.studentCount}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              void runAction(() =>
                                apiFetch(`/student-groups/${g.id}`, { method: 'DELETE' })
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

      {section === 'subjects' && (
        <>
          <NeuCard>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiFetch('/subjects', {
                    method: 'POST',
                    body: JSON.stringify({
                      departmentId: subDeptId,
                      code: subCode,
                      name: subName,
                      sessionType: subType,
                      weeklyHours: subHours,
                      preferredRoomType: subRoomType,
                      requiredEquipment: subEquip
                        .split(',')
                        .map((x) => x.trim())
                        .filter(Boolean),
                    }),
                  });
                  setSubCode('');
                  setSubName('');
                  setSubEquip('');
                });
              }}
              className="space-y-4"
            >
              <h2 className="text-sm font-bold text-[#242522]">Add Curriculum Subject</h2>
              <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 text-xs">
                <select
                  value={subDeptId}
                  onChange={(e) => setSubDeptId(e.target.value)}
                  className="neu-input px-3 py-2 text-xs text-[#242522]"
                >
                  {data.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code}
                    </option>
                  ))}
                </select>
                <input
                  required
                  value={subCode}
                  onChange={(e) => setSubCode(e.target.value)}
                  placeholder="Code (e.g. CS508)"
                  className="neu-input px-3.5 py-2 text-xs text-[#242522]"
                />
                <input
                  required
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  placeholder="Subject Name"
                  className="neu-input px-3.5 py-2 text-xs text-[#242522] sm:col-span-2"
                />
                <select
                  value={subType}
                  onChange={(e) => setSubType(e.target.value as SessionType)}
                  className="neu-input px-3 py-2 text-xs text-[#242522]"
                >
                  <option value="THEORY">THEORY</option>
                  <option value="PRACTICAL">PRACTICAL</option>
                  <option value="SEMINAR">SEMINAR</option>
                </select>
                <select
                  value={subRoomType}
                  onChange={(e) => setSubRoomType(e.target.value as RoomType)}
                  className="neu-input px-3 py-2 text-xs text-[#242522]"
                >
                  <option value="CLASSROOM">CLASSROOM</option>
                  <option value="COMPUTER_LAB">COMPUTER_LAB</option>
                  <option value="SPECIALIZED_LAB">SPECIALIZED_LAB</option>
                  <option value="SEMINAR_ROOM">SEMINAR_ROOM</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={subHours}
                  onChange={(e) => setSubHours(Number(e.target.value))}
                  placeholder="Weekly hours"
                  className="neu-input px-3.5 py-2 text-xs text-[#242522] font-mono tabular-nums"
                />
                <input
                  value={subEquip}
                  onChange={(e) => setSubEquip(e.target.value)}
                  placeholder="Required equipment (comma-separated)"
                  className="neu-input px-3.5 py-2 text-xs text-[#242522] sm:col-span-2"
                />
              </div>
              <NeuButton type="submit" variant="primary" disabled={busy}>
                <Plus className="w-3.5 h-3.5" />
                <span>Add Subject</span>
              </NeuButton>
            </form>
          </NeuCard>

          <NeuCard padding="none" className="overflow-hidden">
            {data.subjects.length === 0 ? (
              <NeuEmptyState
                icon={<BookOpen className="w-5 h-5" />}
                title="No curriculum subjects"
                description="Add theory, practical lab, or seminar subjects above."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="neu-table-head">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Code</th>
                      <th className="px-4 py-3 font-semibold">Subject</th>
                      <th className="px-4 py-3 font-semibold">Dept</th>
                      <th className="px-4 py-3 font-semibold">Type</th>
                      <th className="px-4 py-3 font-semibold">Room Requirement</th>
                      <th className="px-4 py-3 font-semibold text-right">Weekly Hrs</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E0D8]">
                    {data.subjects.map((s) => (
                      <tr key={s.id} className="hover:bg-[#ECEAE3]/45 transition-colors">
                        <td className="px-4 py-3 font-mono font-bold text-[#242522]">{s.code}</td>
                        <td className="px-4 py-3 text-[#242522] font-medium">{s.name}</td>
                        <td className="px-4 py-3 text-[#777872]">
                          {deptMap.get(s.departmentId)?.code}
                        </td>
                        <td className="px-4 py-3 font-mono text-[#777872]">{s.sessionType}</td>
                        <td className="px-4 py-3 font-mono text-[#777872]">
                          {s.preferredRoomType}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#242522]">
                          {s.weeklyHours}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              void runAction(() =>
                                apiFetch(`/subjects/${s.id}`, { method: 'DELETE' })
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
    </div>
  );
}
