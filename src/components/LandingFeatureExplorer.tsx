import { useState } from 'react';
import {
  ArrowLeftRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Cpu,
  FileDown,
  FileSpreadsheet,
  Grid3X3,
  Lock,
  Sparkles,
  Unlock,
} from 'lucide-react';
import {
  NeuAlert,
  NeuButton,
  NeuCard,
  NeuChip,
  NeuProgress,
  NeuTabs,
} from './ui/NeuPrimitives.tsx';

type FeatureTabId = 'solver' | 'editor' | 'copilot' | 'student-pdf' | 'excel-calendar';

interface LandingFeatureExplorerProps {
  onOpenStudentPortal: (groupId?: string) => void;
  onDownloadSamplePdf?: () => void;
  canDownloadLivePdf: boolean;
}

interface SampleSlot {
  id: string;
  day: 'Mon' | 'Tue' | 'Wed';
  period: string;
  code: string;
  subject: string;
  faculty: string;
  room: string;
  type: 'THEORY' | 'PRACTICAL';
  locked: boolean;
}

const INITIAL_SAMPLE_SLOTS: SampleSlot[] = [
  {
    id: 's1',
    day: 'Mon',
    period: 'P1–P2 · 08:30–10:10',
    code: 'AL-501',
    subject: 'Deep Learning Lab (2p)',
    faculty: 'Prof. Meenali Paul',
    room: 'Lab 4',
    type: 'PRACTICAL',
    locked: true,
  },
  {
    id: 's2',
    day: 'Tue',
    period: 'P3 · 10:10–11:00',
    code: 'CY-502',
    subject: 'Network Security',
    faculty: 'Prof. Neha Sharma',
    room: 'CR-09',
    type: 'THEORY',
    locked: false,
  },
  {
    id: 's3',
    day: 'Wed',
    period: 'P4 · 11:00–11:50',
    code: 'AL-302',
    subject: 'Data Structures',
    faculty: 'Prof. Sarika Saxena',
    room: 'CR-02',
    type: 'THEORY',
    locked: false,
  },
  {
    id: 's4',
    day: 'Wed',
    period: 'P5–P6 · 12:30–02:10',
    code: 'CY-304',
    subject: 'Python Programming Lab (2p)',
    faculty: 'Prof. Ruchi Gupta',
    room: 'Lab 7',
    type: 'PRACTICAL',
    locked: false,
  },
];

const COPILOT_EXAMPLES = [
  {
    id: 'unavail',
    prompt: 'Do not schedule Prof. Neha Sharma on Wednesday without breaking practical labs.',
    action: 'REPAIR_FACULTY_UNAVAILABILITY',
    scope: 'ENTIRE_COLLEGE (3rd & 5th Sem)',
    impact: 'Reassigned 3 Wednesday sessions to qualified slots · 0 hard conflicts · 100% labs preserved',
    score: 96,
  },
  {
    id: 'labs',
    prompt: 'Keep all 3rd & 5th Sem practical labs in consecutive 2-period blocks away from Lunch.',
    action: 'OPTIMIZE_LAB_CONTINUITY',
    scope: 'AL-III A–D, CY-III A–B, AL-V A–B, CY-V A–B',
    impact: 'Verified 42 consecutive 2-period practical blocks across Lab 1–Lab 8 · 0 lunch splits',
    score: 98,
  },
  {
    id: 'balance',
    prompt: 'Balance weekly teaching load evenly across shared AIML and Cyber Security faculty.',
    action: 'REBALANCE_WORKLOAD',
    scope: '40 Faculty Members · 256 Sessions',
    impact: 'Reduced peak daily load variance by 34% while respecting every locked class',
    score: 95,
  },
];

export function LandingFeatureExplorer({
  onOpenStudentPortal,
  onDownloadSamplePdf,
  canDownloadLivePdf,
}: LandingFeatureExplorerProps) {
  const [activeTab, setActiveTab] = useState<FeatureTabId>('solver');

  // Solver simulator state
  const [rules, setRules] = useState({
    labBlocks: true,
    lunchGuard: true,
    facultyCap: true,
    roomCapacity: true,
  });

  // Editor simulator state
  const [sampleSlots, setSampleSlots] = useState<SampleSlot[]>(INITIAL_SAMPLE_SLOTS);
  const [selectedSlotId, setSelectedSlotId] = useState<string>('s1');
  const [editorLens, setEditorLens] = useState<'SECTION' | 'FACULTY' | 'ROOM'>('SECTION');
  const [swapNote, setSwapNote] = useState<string | null>(null);

  // Copilot simulator state
  const [copilotIdx, setCopilotIdx] = useState<number>(0);
  const [copilotDecision, setCopilotDecision] = useState<'PENDING' | 'APPROVED' | 'DISCARDED'>(
    'PENDING'
  );

  // Student PDF simulator state
  const [pdfMode, setPdfMode] = useState<'SECTION_WEEKLY' | 'MASTER_NOTICEBOARD'>(
    'SECTION_WEEKLY'
  );
  const [showLegend, setShowLegend] = useState(true);

  // Excel & Calendar simulator state
  const [opsSubTab, setOpsSubTab] = useState<'excel' | 'calendar'>('excel');

  const enabledRuleCount = Object.values(rules).filter(Boolean).length;
  const selectedSlot = sampleSlots.find((s) => s.id === selectedSlotId) ?? sampleSlots[0];
  const activeCopilot = COPILOT_EXAMPLES[copilotIdx] ?? COPILOT_EXAMPLES[0];

  const handleToggleLock = (id: string) => {
    setSampleSlots((prev) => prev.map((s) => (s.id === id ? { ...s, locked: !s.locked } : s)));
    setSwapNote(null);
  };

  const handleQuickSwap = () => {
    setSampleSlots((prev) => {
      const a = prev.find((s) => s.id === 's2');
      const b = prev.find((s) => s.id === 's3');
      if (!a || !b || a.locked || b.locked) {
        setSwapNote('Unlock Network Security and Data Structures first to swap their slots.');
        return prev;
      }
      setSwapNote(`Swapped ${a.code} (${a.day}) and ${b.code} (${b.day}) with zero conflicts.`);
      return prev.map((s) => {
        if (s.id === 's2') return { ...s, day: b.day, period: b.period };
        if (s.id === 's3') return { ...s, day: a.day, period: a.period };
        return s;
      });
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold text-[#777872]">
            Core Capabilities · Interactive Walkthrough
          </p>
          <h2 className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-[#242522] [text-wrap:balance]">
            Explore every scheduling workflow before signing in
          </h2>
        </div>

        <NeuTabs
          variant="pill"
          value={activeTab}
          onChange={setActiveTab}
          items={[
            { id: 'solver', label: 'Constraint Solver', icon: <Cpu className="w-3.5 h-3.5" /> },
            { id: 'editor', label: 'Drag & Drop Grid', icon: <Grid3X3 className="w-3.5 h-3.5" /> },
            { id: 'copilot', label: 'AI Copilot', icon: <Sparkles className="w-3.5 h-3.5" /> },
            {
              id: 'student-pdf',
              label: 'Student PDF',
              icon: <FileDown className="w-3.5 h-3.5" />,
            },
            {
              id: 'excel-calendar',
              label: 'Excel & Calendar',
              icon: <FileSpreadsheet className="w-3.5 h-3.5" />,
            },
          ]}
        />
      </div>

      <NeuCard variant="container" padding="lg">
        {activeTab === 'solver' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-4">
              <div className="text-xs font-mono text-[#777872]">01. Mathematical Optimization</div>
              <h3 className="text-xl font-bold text-[#242522]">
                Solve an entire college simultaneously with zero hard conflicts
              </h3>
              <p className="text-sm text-[#777872] leading-relaxed">
                Instead of piecing departments together one spreadsheet at a time, CAMPUSGRID
                computes faculty, classroom, laboratory, and section placements together and checks
                every output through an independent 12-rule validator.
              </p>
              <div className="pt-2 space-y-2.5 text-xs text-[#242522]">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#242522]" />
                  <span>
                    Prevents teacher, student-group, and room double bookings across shared
                    departments.
                  </span>
                </div>
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#242522]" />
                  <span>
                    Keeps multi-period practical labs consecutive and strictly outside lunch recess.
                  </span>
                </div>
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#242522]" />
                  <span>
                    Generates multiple draft alternatives while leaving administrator-locked slots
                    untouched.
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-4">
              <div className="rounded-[18px] neu-inset p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#242522]">
                    Interactive Constraint Guard Simulator
                  </span>
                  <span className="text-xs font-mono tabular-nums text-[#777872]">
                    {enabledRuleCount}/4 Institutional Guards Active
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(
                    [
                      [
                        'labBlocks',
                        'Consecutive 2-Period Practical Labs',
                        'Pairs lab periods without splitting across days',
                      ],
                      [
                        'lunchGuard',
                        '11:50–12:30 Lunch Recess Guard',
                        'Blocks multi-period sessions from spanning lunch',
                      ],
                      [
                        'facultyCap',
                        'Weekly Faculty Workload Caps',
                        'Balances teaching load across shared instructors',
                      ],
                      [
                        'roomCapacity',
                        'Lab Type & Seat Capacity Match',
                        'Matches student strength to classrooms and labs',
                      ],
                    ] as const
                  ).map(([key, title, subtitle]) => {
                    const active = rules[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setRules((prev) => ({ ...prev, [key]: !prev[key] }))}
                        className={`text-left p-3.5 rounded-[14px] transition-all cursor-pointer ${
                          active ? 'neu-chip-selected' : 'neu-surface-sm hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#242522]">
                          <span>{title}</span>
                          {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </div>
                        <div className="mt-1 text-[11px] text-[#555650]">{subtitle}</div>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#242522]">
                      Estimated Schedule Quality Score
                    </span>
                    <span className="font-mono tabular-nums font-bold text-[#242522]">
                      {72 + enabledRuleCount * 7}/100
                    </span>
                  </div>
                  <NeuProgress
                    value={72 + enabledRuleCount * 7}
                    tone={enabledRuleCount === 4 ? 'mint' : enabledRuleCount >= 2 ? 'warning' : 'error'}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'editor' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-4">
              <div className="text-xs font-mono text-[#777872]">02. Complete Manual Control</div>
              <h3 className="text-xl font-bold text-[#242522]">
                Drag sessions, swap two slots, and lock protected classes
              </h3>
              <p className="text-sm text-[#777872] leading-relaxed">
                Administrators retain final authority over every slot. Switch perspectives between
                Section, Department, Faculty, and Room grids, use multi-select bulk actions, and
                rely on instant validation with full undo and redo history.
              </p>

              <div className="space-y-2.5 pt-1">
                <div className="text-xs font-semibold text-[#242522]">Try the mini-editor:</div>
                <div className="flex flex-wrap gap-2">
                  <NeuChip
                    label="Section View"
                    selected={editorLens === 'SECTION'}
                    onClick={() => setEditorLens('SECTION')}
                  />
                  <NeuChip
                    label="Faculty View"
                    selected={editorLens === 'FACULTY'}
                    onClick={() => setEditorLens('FACULTY')}
                  />
                  <NeuChip
                    label="Room View"
                    selected={editorLens === 'ROOM'}
                    onClick={() => setEditorLens('ROOM')}
                  />
                </div>
                <div className="pt-2">
                  <NeuButton variant="primary" size="sm" onClick={handleQuickSwap}>
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>Test Safe Two-Slot Swap</span>
                  </NeuButton>
                </div>
                {swapNote && (
                  <NeuAlert tone="success" onDismiss={() => setSwapNote(null)}>
                    {swapNote}
                  </NeuAlert>
                )}
              </div>
            </div>

            <div className="lg:col-span-7 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {sampleSlots.map((slot) => {
                  const isSelected = slot.id === selectedSlot.id;
                  return (
                    <div
                      key={slot.id}
                      onClick={() => setSelectedSlotId(slot.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedSlotId(slot.id);
                        }
                      }}
                      className={`p-4 rounded-[16px] text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'neu-chip-selected'
                          : slot.type === 'PRACTICAL'
                          ? 'neu-surface-sm !bg-[#E4F4EE] border-[#BFEAD9]'
                          : 'neu-surface-sm hover:bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[11px] font-mono tabular-nums text-[#555650]">
                            {slot.day} · {slot.period}
                          </div>
                          <div className="mt-1 text-sm font-bold text-[#242522] truncate">
                            {editorLens === 'FACULTY'
                              ? slot.faculty
                              : editorLens === 'ROOM'
                              ? `${slot.room} · ${slot.code}`
                              : `${slot.code} · ${slot.subject}`}
                          </div>
                          <div className="mt-1 text-xs text-[#555650] truncate">
                            {editorLens === 'FACULTY'
                              ? `${slot.code} · ${slot.room}`
                              : editorLens === 'ROOM'
                              ? `${slot.subject} · ${slot.faculty}`
                              : `${slot.faculty} · ${slot.room}`}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleLock(slot.id);
                          }}
                          title={slot.locked ? 'Unlock sample class' : 'Lock sample class'}
                          className={`p-1.5 rounded-[10px] shrink-0 cursor-pointer transition-colors ${
                            slot.locked
                              ? 'bg-[#242522] text-[#F8F7F2]'
                              : 'bg-[#ECEAE3] text-[#777872] hover:text-[#242522]'
                          }`}
                        >
                          {slot.locked ? (
                            <Lock className="w-3.5 h-3.5" />
                          ) : (
                            <Unlock className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-[14px] neu-inset px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2">
                <span className="text-[#242522] font-medium">
                  Inspecting <span className="font-bold">{selectedSlot.code}</span> —{' '}
                  {selectedSlot.locked
                    ? 'Locked against automatic solver moves'
                    : 'Unlocked and eligible for drag-and-drop or swap'}
                </span>
                <span className="font-mono tabular-nums text-[#777872]">
                  {selectedSlot.type} · {selectedSlot.room}
                </span>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'copilot' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-4">
              <div className="text-xs font-mono text-[#777872]">
                03. Natural-Language Scheduling Assistant
              </div>
              <h3 className="text-xl font-bold text-[#242522]">
                Give scheduling instructions in plain English with human approval
              </h3>
              <p className="text-sm text-[#777872] leading-relaxed">
                Describe faculty absences, lab rules, or workload goals naturally. CAMPUSGRID AI
                maps your prompt to verified database IDs, executes the solver, checks all 12 hard
                constraints, and awaits your explicit approval before saving.
              </p>

              <div className="space-y-2 pt-1">
                <div className="text-xs font-semibold text-[#242522]">
                  Select a real prompt to preview:
                </div>
                {COPILOT_EXAMPLES.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setCopilotIdx(idx);
                      setCopilotDecision('PENDING');
                    }}
                    className={`w-full text-left p-3 rounded-[14px] text-xs leading-relaxed transition-all cursor-pointer ${
                      copilotIdx === idx ? 'neu-chip-selected font-semibold' : 'neu-surface-sm hover:bg-white'
                    }`}
                  >
                    "{item.prompt}"
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 space-y-4">
              <div className="rounded-[18px] neu-inset p-5 space-y-4">
                <div className="flex justify-end">
                  <div className="max-w-md rounded-[18px] bg-[#9BECCE] px-4 py-3 text-xs font-medium text-[#242522] shadow-[var(--neu-shadow-mint)]">
                    {activeCopilot.prompt}
                  </div>
                </div>

                <NeuCard variant="raised" padding="sm" className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#242522]">
                      Verified Draft Proposal · Score {activeCopilot.score}/100
                    </span>
                    <span className="font-mono tabular-nums text-[#777872]">
                      0 Hard Conflicts
                    </span>
                  </div>

                  <div className="rounded-[12px] neu-inset px-3 py-2.5 font-mono text-[11px] text-[#242522]">
                    Action: {activeCopilot.action} · Scope: {activeCopilot.scope}
                  </div>

                  <p className="text-xs text-[#777872] leading-relaxed">{activeCopilot.impact}</p>

                  {copilotDecision === 'PENDING' ? (
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <NeuButton
                        size="sm"
                        variant="secondary"
                        onClick={() => setCopilotDecision('DISCARDED')}
                      >
                        Discard Draft
                      </NeuButton>
                      <NeuButton
                        size="sm"
                        variant="primary"
                        onClick={() => setCopilotDecision('APPROVED')}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve & Open in Editor</span>
                      </NeuButton>
                    </div>
                  ) : (
                    <NeuAlert
                      tone={copilotDecision === 'APPROVED' ? 'success' : 'info'}
                      onDismiss={() => setCopilotDecision('PENDING')}
                    >
                      {copilotDecision === 'APPROVED'
                        ? 'Draft approved — ready to inspect or publish to students in the full editor.'
                        : 'Proposal discarded — active published timetable remains unchanged.'}
                    </NeuAlert>
                  )}
                </NeuCard>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'student-pdf' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-4">
              <div className="text-xs font-mono text-[#777872]">
                04. Direct Student Distribution
              </div>
              <h3 className="text-xl font-bold text-[#242522]">
                Formatted student PDFs and zero-login self-service portal
              </h3>
              <p className="text-sm text-[#777872] leading-relaxed">
                Export single-section weekly handouts, 3rd or 5th semester packs, or noticeboard
                master sheets in one click—or share a direct read-only portal URL so students always
                download the latest published schedule.
              </p>

              <div className="space-y-3 pt-1">
                <div className="flex flex-wrap gap-2">
                  <NeuChip
                    label="Section Weekly Handout"
                    selected={pdfMode === 'SECTION_WEEKLY'}
                    onClick={() => setPdfMode('SECTION_WEEKLY')}
                  />
                  <NeuChip
                    label="Master Noticeboard Sheet"
                    selected={pdfMode === 'MASTER_NOTICEBOARD'}
                    onClick={() => setPdfMode('MASTER_NOTICEBOARD')}
                  />
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#242522] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showLegend}
                    onChange={(e) => setShowLegend(e.target.checked)}
                    className="accent-[#80DDB9] w-4 h-4 rounded"
                  />
                  <span>Include Subject & Faculty Legend footer</span>
                </label>

                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  {canDownloadLivePdf && onDownloadSamplePdf && (
                    <NeuButton variant="primary" onClick={onDownloadSamplePdf}>
                      <FileDown className="w-4 h-4" />
                      <span>Download Live Sample PDF</span>
                    </NeuButton>
                  )}
                  <NeuButton variant="secondary" onClick={() => onOpenStudentPortal()}>
                    <span>Open Student Portal</span>
                  </NeuButton>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-[18px] border border-[#E2E0D8] bg-[#F8F7F2] overflow-hidden shadow-[var(--neu-shadow-subtle)]">
                <div className="bg-[#ECEAE3] px-4 py-3 border-b border-[#E2E0D8] flex items-center justify-between text-xs">
                  <span className="font-bold text-[#242522]">
                    {pdfMode === 'SECTION_WEEKLY'
                      ? 'Weekly Handout · 1 Page per Section (Landscape A4)'
                      : 'Master Noticeboard · All Sections Side-by-Side'}
                  </span>
                  <span className="font-mono text-[11px] text-[#777872]">w.e.f 16/11/2026</span>
                </div>
                <div className="p-4 space-y-3 text-xs">
                  <div className="grid grid-cols-4 gap-2 font-mono text-[11px]">
                    <div className="p-2.5 rounded-[10px] bg-[#ECEAE3]/70 font-semibold text-[#242522]">
                      08:30–10:10
                    </div>
                    <div className="p-2.5 rounded-[10px] bg-[#A5E5CF]/40 text-[#242522]">
                      <div className="font-bold">DAA / IOT Lab</div>
                      <div className="text-[10px] text-[#555650]">Lab 6 · 2p block</div>
                    </div>
                    <div className="p-2.5 rounded-[10px] bg-[#F2F1EC] text-[#242522]">
                      <div className="font-bold">OS · CR-09</div>
                      <div className="text-[10px] text-[#777872]">Dr. M. Fatima</div>
                    </div>
                    <div className="p-2.5 rounded-[10px] bg-[#A5E5CF]/40 text-[#242522]">
                      <div className="font-bold">DBMS Lab</div>
                      <div className="text-[10px] text-[#555650]">Lab 2 · 2p block</div>
                    </div>
                  </div>
                  <div className="px-3 py-2 rounded-[10px] bg-[#F3D98B]/40 text-center font-semibold text-[#242522] text-[11px]">
                    11:50–12:30 · Institutional Lunch Recess
                  </div>
                  {showLegend && (
                    <div className="pt-2 border-t border-[#E2E0D8] flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#777872]">
                      <span>DAA · Design & Analysis of Algorithms</span>
                      <span>IOT · Internet of Things</span>
                      <span>OS · Operating Systems</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'excel-calendar' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-4">
              <div className="text-xs font-mono text-[#777872]">
                05. Institutional Data & Monthly Calendar
              </div>
              <h3 className="text-xl font-bold text-[#242522]">
                Validated Excel onboarding and non-shifting monthly projections
              </h3>
              <p className="text-sm text-[#777872] leading-relaxed">
                Onboard departments, faculty rosters, rooms, and course loads from pre-formatted
                `.xlsx` templates with row-level validation, then project your approved weekly grid
                onto any month with clean holiday and substitution handling.
              </p>

              <div className="flex flex-wrap gap-2 pt-1">
                <NeuChip
                  label="Excel Validation Preview"
                  icon={<FileSpreadsheet className="w-3.5 h-3.5" />}
                  selected={opsSubTab === 'excel'}
                  onClick={() => setOpsSubTab('excel')}
                />
                <NeuChip
                  label="Monthly Calendar Preview"
                  icon={<CalendarDays className="w-3.5 h-3.5" />}
                  selected={opsSubTab === 'calendar'}
                  onClick={() => setOpsSubTab('calendar')}
                />
              </div>
            </div>

            <div className="lg:col-span-7">
              {opsSubTab === 'excel' ? (
                <div className="rounded-[18px] border border-[#E2E0D8] overflow-hidden bg-[#F8F7F2]">
                  <div className="px-4 py-3 neu-table-head flex items-center justify-between text-xs font-semibold">
                    <span>CourseAssignments.xlsx · Pre-Commit Validation</span>
                    <span className="font-mono tabular-nums text-[#777872]">3 Checked · 2 Valid</span>
                  </div>
                  <div className="divide-y divide-[#E2E0D8] text-xs">
                    <div className="px-4 py-3 flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#242522]">
                        AL-III(A) · DS · Prof. Sarika Saxena
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-[#242522]">
                        Valid · 4p/wk
                      </span>
                    </div>
                    <div className="px-4 py-3 flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#242522]">
                        CY-V A · OS Lab · Dr. M. Fatima
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-[#242522]">
                        Valid · [2]p block
                      </span>
                    </div>
                    <div className="px-4 py-3 bg-[#E99A96]/25 flex items-center justify-between gap-2">
                      <span className="font-mono text-[#242522]">
                        AL-V B · NLP · Unknown Room CR-99
                      </span>
                      <span className="text-[11px] font-semibold text-[#242522]">
                        Flagged before commit
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-[18px] neu-inset p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between font-bold text-[#242522]">
                    <span>January 2027 · Monthly Projection</span>
                    <span className="font-mono text-[11px] text-[#777872]">
                      Holidays never auto-shift weekly slots
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="p-3 rounded-[14px] bg-[#F8F7F2] border border-[#E2E0D8]">
                      <div className="font-mono text-[11px] text-[#777872]">2027-01-15</div>
                      <div className="font-bold text-[#242522] mt-1">Tech Symposium</div>
                      <div className="text-[11px] text-[#777872] mt-0.5">
                        Afternoon override logged
                      </div>
                    </div>
                    <div className="p-3 rounded-[14px] bg-[#E99A96]/35 border border-[#E99A96]/70">
                      <div className="font-mono text-[11px] text-[#242522]">2027-01-26</div>
                      <div className="font-bold text-[#242522] mt-1">Republic Day</div>
                      <div className="text-[11px] text-[#242522] mt-0.5">
                        Classes suspended cleanly
                      </div>
                    </div>
                    <div className="p-3 rounded-[14px] bg-[#F3D98B]/45 border border-[#E2E0D8]">
                      <div className="font-mono text-[11px] text-[#242522]">2027-01-29</div>
                      <div className="font-bold text-[#242522] mt-1">Lab Evaluation</div>
                      <div className="text-[11px] text-[#242522] mt-0.5">
                        Lab 5 & Lab 7 reserved
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </NeuCard>
    </div>
  );
}
