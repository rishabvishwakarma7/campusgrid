import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Cpu,
  History,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import {
  AiScheduleRequestRecord,
  BootstrapData,
  ScoreBreakdown,
  SessionPlacement,
  TimetableVersion,
  ValidationReport,
} from '../types/campus.ts';
import {
  NeuAlert,
  NeuButton,
  NeuCard,
  NeuEmptyState,
  NeuInput,
} from './ui/NeuPrimitives.tsx';

interface AiCopilotViewProps {
  data: BootstrapData;
  onRefresh: () => Promise<void>;
  onOpenInEditor: (versionId: string) => Promise<void>;
}

const EXAMPLE_PROMPTS = [
  'Create the complete timetable across 3rd Sem (AL-III A–D, CY-III A–B) and 5th Sem (CY-V A–B, AL-V A–B) using all 40 faculty members, CR-01–10 and Lab 1–8.',
  'Generate the 3rd semester timetable for AL-III(A), AL-III(B), CY-III(A), and CY-III(B) with consecutive 2-period Python and Data Structures labs.',
  'Do not schedule Prof. Neha Sharma on Wednesday without breaking 3rd or 5th Sem practical labs.',
  'Schedule all practical sessions in consecutive two-period blocks (never across 11:50–12:30 Lunch) and allocate Lab 1–Lab 8.',
  'Distribute the teaching workload evenly among shared faculty teaching across both 3rd and 5th semesters.',
  'Reorganize the complete 3rd and 5th Sem timetable, keep Friday afternoon lighter where possible, and maintain all laboratory continuity rules.',
  'Dr. Nidhi Singh is unavailable on Thursday. Find the best replacement arrangement across 3rd and 5th Sem.',
  'Why is there a scheduling conflict or workload imbalance in the current timetable?',
];

interface ChatItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  structured?: Record<string, unknown>;
  requestRecord?: AiScheduleRequestRecord;
  proposed?: {
    version: TimetableVersion;
    sessions: SessionPlacement[];
    validation: ValidationReport;
    score: ScoreBreakdown;
  } | null;
  repairSummary?: string[];
  validation?: ValidationReport;
}

export function AiCopilotView({ data, onRefresh, onOpenInEditor }: AiCopilotViewProps) {
  const [prompt, setPrompt] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [stageLabel, setStageLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatItem[]>([]);

  const groupMap = new Map(data.studentGroups.map((g) => [g.id, g]));
  const subjectMap = new Map(data.subjects.map((s) => [s.id, s]));
  const facultyMap = new Map(data.faculty.map((f) => [f.id, f]));
  const roomMap = new Map(data.rooms.map((r) => [r.id, r]));

  const handleSubmit = async (customPrompt?: string) => {
    const text = (customPrompt ?? prompt).trim();
    if (!text || isProcessing) return;

    setErrorMsg(null);
    setPrompt('');
    const userItem: ChatItem = { id: `u-${Date.now()}`, role: 'user', text };
    setMessages((prev) => [...prev, userItem]);

    setIsProcessing(true);
    setStageLabel('Interpreting natural-language constraints and resolving college IDs...');

    try {
      const historyPayload = messages.slice(-6).map((m) => ({ role: m.role, text: m.text }));
      setTimeout(() => {
        setStageLabel('Running mathematical constraint solver and independent validator...');
      }, 900);

      const res = await apiFetch<{
        request: AiScheduleRequestRecord;
        structured: Record<string, unknown>;
        proposed: {
          version: TimetableVersion;
          sessions: SessionPlacement[];
          validation: ValidationReport;
          score: ScoreBreakdown;
        } | null;
        repairSummary?: string[];
        validation?: ValidationReport;
      }>('/ai/schedule-request', {
        method: 'POST',
        body: JSON.stringify({
          prompt: text,
          baseVersionId: data.selectedVersion?.id,
          history: historyPayload,
        }),
      });

      const assistantItem: ChatItem = {
        id: res.request.id,
        role: 'assistant',
        text: res.request.explanation || res.request.clarificationQuestion || 'Request processed.',
        structured: res.structured,
        requestRecord: res.request,
        proposed: res.proposed,
        repairSummary: res.repairSummary,
        validation: res.validation,
      };
      setMessages((prev) => [...prev, assistantItem]);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI Schedule Copilot request failed.');
    } finally {
      setIsProcessing(false);
      setStageLabel('');
    }
  };

  const handleApproveProposal = async (item: ChatItem) => {
    if (!item.requestRecord) return;
    try {
      await apiFetch(`/ai/requests/${item.requestRecord.id}/approve`, { method: 'POST' });
      await onRefresh();
      if (item.proposed?.version.id) {
        await onOpenInEditor(item.proposed.version.id);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to approve proposal.');
    }
  };

  const handleRejectProposal = async (item: ChatItem) => {
    if (!item.requestRecord) return;
    try {
      await apiFetch(`/ai/requests/${item.requestRecord.id}/reject`, { method: 'POST' });
      await onRefresh();
      setMessages((prev) =>
        prev.map((m) =>
          m.id === item.id && m.requestRecord
            ? { ...m, requestRecord: { ...m.requestRecord, approvalStatus: 'REJECTED' } }
            : m
        )
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to discard proposal.');
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
      {/* Main Conversational Copilot */}
      <NeuCard
        padding="none"
        className="xl:col-span-2 flex flex-col min-h-[680px] overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#E2E0D8] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[14px] bg-[#9BECCE] text-[#242522] flex items-center justify-center shadow-[var(--neu-shadow-mint)] shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-[#242522]">
                CAMPUSGRID AI — Smart Schedule Copilot
              </h1>
              <p className="text-xs text-[#777872]">
                Natural-language constraints translated to verified solver runs · Admin approval
                required
              </p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full neu-inset text-xs font-mono tabular-nums text-[#242522]">
            Active base: v{data.selectedVersion?.versionNumber ?? 1}
          </span>
        </div>

        {/* Conversation Area */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {messages.length === 0 && (
            <div className="space-y-4">
              <div className="p-4 rounded-[16px] neu-inset text-sm text-[#242522] leading-relaxed">
                Describe any college-wide or departmental scheduling goal, faculty unavailability,
                lab continuity rule, or conflict repair request. The copilot extracts structured
                constraints using real database IDs, executes the mathematical optimizer, verifies
                all 12 hard constraints, and presents a preview for your approval.
              </div>
              <div>
                <div className="text-xs font-bold text-[#242522] mb-2.5">
                  Administrator Command Examples
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {EXAMPLE_PROMPTS.map((ex, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => void handleSubmit(ex)}
                      className="neu-surface-sm text-left p-3.5 text-xs text-[#242522] hover:bg-white leading-relaxed cursor-pointer"
                    >
                      {ex}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-3xl p-4 text-sm ${
                  m.role === 'user'
                    ? 'rounded-[20px] bg-[#9BECCE] text-[#242522] shadow-[var(--neu-shadow-mint)] font-medium'
                    : 'neu-surface-sm w-full text-[#242522]'
                }`}
              >
                <p className="leading-relaxed whitespace-pre-wrap">{m.text}</p>

                {m.structured && (
                  <div className="mt-3 pt-3 border-t border-[#E2E0D8] text-xs text-[#777872] space-y-1.5">
                    <div className="font-bold text-[#242522]">
                      Extracted Optimization Parameters
                    </div>
                    <div className="font-mono text-[11px] neu-inset rounded-[12px] p-2.5 overflow-x-auto text-[#242522]">
                      Action: {String(m.structured.action)} · Scope: {String(m.structured.scope)} ·
                      Preserve Locked: {String(m.structured.preserveLockedSessions)} · Lab Block:{' '}
                      {String(m.structured.labBlockDuration)}p
                    </div>
                  </div>
                )}

                {m.repairSummary && m.repairSummary.length > 0 && (
                  <ul className="mt-2.5 pl-4 list-disc text-xs text-[#242522] space-y-1">
                    {m.repairSummary.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                )}

                {m.proposed && (
                  <NeuCard className="mt-4 space-y-3" padding="sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-[#242522]">
                        {m.proposed.validation.isValid ? (
                          <CheckCircle2 className="w-4 h-4 text-[#242522]" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-[#242522]" />
                        )}
                        <span>
                          Proposed v{m.proposed.version.versionNumber} · Score{' '}
                          <span className="font-mono tabular-nums">
                            {m.proposed.score.totalScore}/100
                          </span>{' '}
                          · {m.proposed.validation.hardConflictCount} Hard Conflicts
                        </span>
                      </div>

                      <div className="text-[11px] font-mono tabular-nums text-[#777872]">
                        {m.proposed.sessions.length} sessions · Status:{' '}
                        {m.requestRecord?.approvalStatus}
                      </div>
                    </div>

                    {m.proposed.validation.conflicts.length > 0 && (
                      <NeuAlert tone="error">
                        <div className="space-y-1">
                          {m.proposed.validation.conflicts.slice(0, 4).map((c) => (
                            <div key={c.id}>
                              <span className="font-bold">{c.type}:</span> {c.message}
                            </div>
                          ))}
                        </div>
                      </NeuAlert>
                    )}

                    <div className="max-h-52 overflow-y-auto border border-[#E2E0D8] rounded-[12px]">
                      <table className="w-full text-left text-xs">
                        <thead className="neu-table-head">
                          <tr>
                            <th className="px-2.5 py-2 font-semibold">Group</th>
                            <th className="px-2.5 py-2 font-semibold">Subject</th>
                            <th className="px-2.5 py-2 font-semibold">Faculty</th>
                            <th className="px-2.5 py-2 font-semibold">Room</th>
                            <th className="px-2.5 py-2 font-semibold">Slot</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E0D8]">
                          {m.proposed.sessions.slice(0, 14).map((s, idx) => (
                            <tr key={idx}>
                              <td className="px-2.5 py-1.5 font-semibold text-[#242522]">
                                {groupMap.get(s.studentGroupId)?.name}
                              </td>
                              <td className="px-2.5 py-1.5 text-[#242522]">
                                {subjectMap.get(s.subjectId)?.code}
                              </td>
                              <td className="px-2.5 py-1.5 text-[#777872]">
                                {facultyMap.get(s.facultyId)?.name}
                              </td>
                              <td className="px-2.5 py-1.5 font-mono text-[#777872]">
                                {roomMap.get(s.roomId)?.code}
                              </td>
                              <td className="px-2.5 py-1.5 font-mono tabular-nums text-[#777872]">
                                D{s.dayOfWeek} · P{s.startPeriod}
                                {s.duration > 1 ? `–P${s.startPeriod + s.duration - 1}` : ''}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {m.requestRecord?.approvalStatus === 'PROPOSED' && (
                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        <NeuButton
                          size="sm"
                          variant="secondary"
                          onClick={() => void handleRejectProposal(m)}
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Discard Proposal</span>
                        </NeuButton>
                        <NeuButton
                          size="sm"
                          variant="primary"
                          onClick={() => void handleApproveProposal(m)}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve & Open in Editor</span>
                        </NeuButton>
                      </div>
                    )}
                  </NeuCard>
                )}
              </div>
            </div>
          ))}

          {isProcessing && (
            <NeuAlert tone="info">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 animate-spin shrink-0" />
                <span>{stageLabel || 'Executing AI Copilot scheduling workflow...'}</span>
              </div>
            </NeuAlert>
          )}

          {errorMsg && (
            <NeuAlert tone="error" onDismiss={() => setErrorMsg(null)}>
              {errorMsg}
            </NeuAlert>
          )}
        </div>

        {/* Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSubmit();
          }}
          className="p-4 border-t border-[#E2E0D8] flex items-center gap-2.5 bg-[#F8F7F2]"
        >
          <NeuInput
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Instruct CAMPUSGRID AI (e.g., Do not schedule Prof. Neha Sharma on Wednesday)..."
            containerClassName="flex-1"
            className="py-2.5 text-sm"
          />
          <NeuButton
            type="submit"
            variant="primary"
            size="lg"
            disabled={isProcessing || !prompt.trim()}
          >
            <Send className="w-4 h-4" />
            <span>Run Copilot</span>
          </NeuButton>
        </form>
      </NeuCard>

      {/* Persistent AI Request Execution History */}
      <NeuCard className="flex flex-col max-h-[680px]">
        <div className="flex items-center gap-2 pb-3 border-b border-[#E2E0D8]">
          <History className="w-4 h-4 text-[#777872]" />
          <h2 className="text-sm font-bold text-[#242522]">AI Scheduling History</h2>
        </div>

        <div className="flex-1 overflow-y-auto mt-3 space-y-3 pr-1">
          {data.aiRequests.length === 0 ? (
            <NeuEmptyState
              icon={<Sparkles className="w-5 h-5" />}
              title="No AI requests logged yet"
              description="Submit a natural-language instruction on the left to start generating verified timetable proposals."
            />
          ) : (
            data.aiRequests.map((req) => (
              <NeuCard key={req.id} variant="subtle" padding="sm" className="space-y-1.5">
                <div className="text-xs font-semibold text-[#242522] line-clamp-2">
                  "{req.prompt}"
                </div>
                <div className="text-[11px] font-mono tabular-nums text-[#777872]">
                  {req.solverStatus} · {req.approvalStatus}
                </div>
                <div className="text-[11px] text-[#777872] line-clamp-2">{req.explanation}</div>
                {req.proposedVersionId && (
                  <button
                    type="button"
                    onClick={() => void onOpenInEditor(req.proposedVersionId!)}
                    className="text-[11px] font-bold text-[#242522] underline decoration-[#9BECCE] decoration-2 underline-offset-4 hover:opacity-80 cursor-pointer"
                  >
                    Inspect proposed timetable →
                  </button>
                )}
              </NeuCard>
            ))
          )}
        </div>
      </NeuCard>
    </div>
  );
}
