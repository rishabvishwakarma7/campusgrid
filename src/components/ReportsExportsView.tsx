import { useState } from 'react';
import { Download, FileDown, FileSpreadsheet, FileText, Settings } from 'lucide-react';
import { apiDownloadBlob, apiFetch } from '../lib/api.ts';
import {
  exportStudentTimetablePdf,
  exportTimetableToPdf,
  toStudentPdfDataset,
} from '../lib/pdfExport.ts';
import { BootstrapData } from '../types/campus.ts';
import {
  NeuButton,
  NeuCard,
  NeuChip,
  NeuPagination,
} from './ui/NeuPrimitives.tsx';

interface ReportsExportsViewProps {
  mode: 'reports' | 'settings';
  data: BootstrapData;
  onRefresh: () => Promise<void>;
}

const AUDIT_PAGE_SIZE = 15;

export function ReportsExportsView({ mode, data, onRefresh }: ReportsExportsViewProps) {
  const version = data.selectedVersion;
  const [auditPage, setAuditPage] = useState(1);

  if (mode === 'settings') {
    return (
      <div className="space-y-6">
        <NeuCard className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-[#242522]">
              Reference College Dataset — SIRT Bhopal (AIML & Cyber Security)
            </h2>
            <p className="text-xs text-[#777872] mt-1">
              Periods 08:30–03:00 (Lunch 11:50–12:30) · 3rd & 5th Sem · 40 faculty members · 10
              sections (AL-III A–D, CY-III A–B, CY-V A–B, AL-V A–B) · CR-01–10 & Lab 1–8
            </p>
          </div>
          <NeuButton
            variant="secondary"
            onClick={() =>
              void apiFetch('/admin/reset-seed', { method: 'POST' }).then(onRefresh)
            }
          >
            Reset to SIRT Bhopal Reference
          </NeuButton>
        </NeuCard>

        <NeuCard className="space-y-4">
          <div className="flex items-center gap-2.5 border-b border-[#E2E0D8] pb-3">
            <div className="w-8 h-8 rounded-[10px] bg-[#9BECCE] text-[#242522] flex items-center justify-center">
              <Settings className="w-4 h-4" />
            </div>
            <h2 className="text-sm font-bold text-[#242522]">
              Institutional Scheduling Rules & Period Configuration
            </h2>
          </div>

          <div className="divide-y divide-[#E2E0D8]">
            {data.schedulingRules.map((rule) => (
              <div key={rule.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                <div>
                  <div className="font-semibold text-[#242522]">{rule.name}</div>
                  <div className="text-[#777872] font-mono mt-0.5">{rule.ruleType}</div>
                </div>
                <NeuChip
                  label={rule.isEnabled ? 'Enabled' : 'Disabled'}
                  selected={rule.isEnabled}
                  onClick={() =>
                    void apiFetch(`/scheduling-rules/${rule.id}`, {
                      method: 'PUT',
                      body: JSON.stringify({ isEnabled: !rule.isEnabled }),
                    }).then(onRefresh)
                  }
                />
              </div>
            ))}
          </div>
        </NeuCard>

        <NeuCard padding="none" className="overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E0D8] text-sm font-bold text-[#242522]">
            Period Bell Schedule ({data.activeTerm.name})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="neu-table-head">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Period #</th>
                  <th className="px-4 py-2.5 font-semibold">Label</th>
                  <th className="px-4 py-2.5 font-semibold">Time Window</th>
                  <th className="px-4 py-2.5 font-semibold">Classification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E0D8]">
                {data.timeSlots.map((slot) => (
                  <tr key={slot.id} className="hover:bg-[#ECEAE3]/45 transition-colors">
                    <td className="px-4 py-2.5 font-mono tabular-nums text-[#242522]">
                      P{slot.periodNumber}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-[#242522]">{slot.label}</td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-[#777872]">
                      {slot.startTime} – {slot.endTime}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[#777872]">
                      {slot.isBreak ? 'LUNCH BREAK' : slot.isAfternoon ? 'AFTERNOON' : 'MORNING'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </NeuCard>
      </div>
    );
  }

  const totalAuditPages = Math.max(1, Math.ceil(data.auditLogs.length / AUDIT_PAGE_SIZE));
  const safeAuditPage = Math.min(auditPage, totalAuditPages);
  const pagedAudit = data.auditLogs.slice(
    (safeAuditPage - 1) * AUDIT_PAGE_SIZE,
    safeAuditPage * AUDIT_PAGE_SIZE
  );

  return (
    <div className="space-y-6">
      <NeuCard className="space-y-4">
        <div>
          <h2 className="text-sm font-bold text-[#242522]">
            Master Schedule Exports — v{version?.versionNumber ?? 1} ({version?.status ?? 'DRAFT'})
          </h2>
          <p className="text-xs text-[#777872] mt-1">
            Download publication-ready Excel workbooks or landscape PDF reports for campus
            noticeboards and department chairs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <NeuButton
            variant="primary"
            disabled={!version}
            onClick={() =>
              version &&
              void apiDownloadBlob(
                `/timetables/${version.id}/export/excel`,
                `CAMPUSGRID_v${version.versionNumber}.xlsx`
              )
            }
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Export Master Excel (.xlsx)</span>
          </NeuButton>

          <NeuButton
            variant="primary"
            disabled={!version}
            onClick={() => exportTimetableToPdf(data, data.sessions, 'Entire College')}
          >
            <FileText className="w-4 h-4" />
            <span>Export College PDF Report</span>
          </NeuButton>

          {data.departments.map((d) => (
            <NeuButton
              key={d.id}
              variant="secondary"
              onClick={() => {
                const groupIds = new Set(
                  data.studentGroups.filter((g) => g.departmentId === d.id).map((g) => g.id)
                );
                const scoped = data.sessions.filter((s) => groupIds.has(s.studentGroupId));
                exportTimetableToPdf(data, scoped, `${d.code} Department`);
              }}
            >
              <Download className="w-3.5 h-3.5" />
              <span>{d.code} PDF</span>
            </NeuButton>
          ))}
        </div>

        <div className="pt-4 border-t border-[#E2E0D8] space-y-2.5">
          <div className="text-xs font-bold text-[#242522]">
            Direct Student Weekly Grid PDFs (Formatted Noticeboard & Section Handouts)
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <NeuButton
              variant="primary"
              disabled={!version}
              onClick={() =>
                exportStudentTimetablePdf(toStudentPdfDataset(data), {
                  groupIds: data.studentGroups.map((g) => g.id),
                  layoutMode: 'SECTION_WEEKLY',
                  includeLegend: true,
                })
              }
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>All 3rd & 5th Sem PDF Pack</span>
            </NeuButton>
            {[3, 5].map((sem) => (
              <NeuButton
                key={sem}
                variant="secondary"
                disabled={!version}
                onClick={() =>
                  exportStudentTimetablePdf(toStudentPdfDataset(data), {
                    groupIds: data.studentGroups
                      .filter((g) => g.semester === sem)
                      .map((g) => g.id),
                    layoutMode: 'SECTION_WEEKLY',
                    includeLegend: true,
                  })
                }
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>{sem === 3 ? '3rd Sem' : '5th Sem'} PDF Pack</span>
              </NeuButton>
            ))}
            {data.studentGroups.map((g) => (
              <NeuButton
                key={g.id}
                variant="secondary"
                size="sm"
                disabled={!version}
                onClick={() =>
                  exportStudentTimetablePdf(toStudentPdfDataset(data), {
                    groupIds: [g.id],
                    layoutMode: 'SECTION_WEEKLY',
                    includeLegend: true,
                  })
                }
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>{g.name} Student PDF</span>
              </NeuButton>
            ))}
          </div>
        </div>
      </NeuCard>

      {/* Audit Trail */}
      <NeuCard padding="none" className="overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E0D8] text-sm font-bold text-[#242522]">
          Administrative Scheduling Audit Trail
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="neu-table-head">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Timestamp</th>
                <th className="px-4 py-2.5 font-semibold">Administrator</th>
                <th className="px-4 py-2.5 font-semibold">Action</th>
                <th className="px-4 py-2.5 font-semibold">Entity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E0D8]">
              {pagedAudit.map((log) => (
                <tr key={log.id} className="hover:bg-[#ECEAE3]/45 transition-colors">
                  <td className="px-4 py-2.5 font-mono tabular-nums text-[#777872]">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-2.5 text-[#242522]">{log.actorEmail}</td>
                  <td className="px-4 py-2.5 font-mono font-semibold text-[#242522]">
                    {log.action}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[#777872]">
                    {log.entityType} · {log.entityId.slice(0, 8)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <NeuPagination
          page={safeAuditPage}
          totalPages={totalAuditPages}
          onPageChange={setAuditPage}
        />
      </NeuCard>
    </div>
  );
}
