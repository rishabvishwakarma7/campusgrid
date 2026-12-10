import { useState } from 'react';
import { CheckCircle2, Download, FileSpreadsheet, Upload, XCircle } from 'lucide-react';
import { apiDownloadBlob, apiFetch } from '../lib/api.ts';
import { BootstrapData } from '../types/campus.ts';
import { NeuAlert, NeuButton, NeuCard, NeuEmptyState } from './ui/NeuPrimitives.tsx';

interface ExcelImportViewProps {
  data: BootstrapData;
  onRefresh: () => Promise<void>;
}

const TEMPLATES = [
  'Departments',
  'AcademicPrograms',
  'StudentGroups',
  'Subjects',
  'Faculty',
  'FacultySubjects',
  'FacultyAvailability',
  'Rooms',
  'TimeSlots',
  'CourseAssignments',
] as const;

interface PreviewRow {
  rowNumber: number;
  data: Record<string, string>;
  isValid: boolean;
  isDuplicate: boolean;
  errors: string[];
}

interface PreviewResponse {
  entityType: string;
  fileName: string;
  headers: string[];
  expectedColumns: string[];
  totalRows: number;
  validCount: number;
  invalidCount: number;
  rows: PreviewRow[];
}

export function ExcelImportView({ data, onRefresh }: ExcelImportViewProps) {
  const [entityType, setEntityType] = useState<string>('Departments');
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFileUpload = async (file: File) => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const fd = new FormData();
      fd.append('entityType', entityType);
      fd.append('file', file);
      const res = await apiFetch<PreviewResponse>('/imports/preview', {
        method: 'POST',
        body: fd,
      });
      setPreview(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to parse Excel workbook.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmCommit = async () => {
    if (!preview) return;
    const validRows = preview.rows.filter((r) => r.isValid).map((r) => r.data);
    if (validRows.length === 0) {
      setErrorMsg('No valid rows available to import.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ inserted: number }>('/imports/confirm', {
        method: 'POST',
        body: JSON.stringify({
          entityType: preview.entityType,
          fileName: preview.fileName,
          rows: validRows,
        }),
      });
      setPreview(null);
      setStatusMsg(`Transactionally imported ${res.inserted} ${preview.entityType} record(s).`);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Transactional import failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Template Library & Upload */}
      <NeuCard className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[14px] bg-[#9BECCE] text-[#242522] flex items-center justify-center shadow-[var(--neu-shadow-mint)] shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#242522]">Validated Excel Import Pipeline</h2>
            <p className="text-xs text-[#777872] mt-0.5">
              Download official .xlsx templates, upload records, inspect row-level validation &
              duplicate checks, and commit transactionally.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {TEMPLATES.map((tpl) => (
            <NeuButton
              key={tpl}
              size="sm"
              variant="secondary"
              onClick={() => void apiDownloadBlob(`/imports/template/${tpl}`, `${tpl}.xlsx`)}
            >
              <Download className="w-3.5 h-3.5" />
              <span>{tpl}.xlsx</span>
            </NeuButton>
          ))}
        </div>

        <div className="pt-4 border-t border-[#E2E0D8] flex flex-wrap items-center gap-3 text-xs">
          <select
            value={entityType}
            onChange={(e) => {
              setEntityType(e.target.value);
              setPreview(null);
            }}
            className="neu-input px-3.5 py-2 text-xs text-[#242522]"
          >
            {TEMPLATES.map((tpl) => (
              <option key={tpl} value={tpl}>
                Target Entity: {tpl}
              </option>
            ))}
          </select>

          <label className="neu-btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0">
            <Upload className="w-4 h-4" />
            <span>{busy ? 'Validating Workbook...' : 'Upload .xlsx File'}</span>
            <input
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFileUpload(file);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        {statusMsg && (
          <NeuAlert tone="success" onDismiss={() => setStatusMsg(null)}>
            {statusMsg}
          </NeuAlert>
        )}
        {errorMsg && (
          <NeuAlert tone="error" onDismiss={() => setErrorMsg(null)}>
            {errorMsg}
          </NeuAlert>
        )}
      </NeuCard>

      {/* Preview & Column Validation */}
      {preview && (
        <NeuCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2E0D8]">
            <div>
              <h3 className="text-sm font-bold text-[#242522]">
                Import Preview — {preview.fileName} ({preview.entityType})
              </h3>
              <p className="text-xs text-[#777872] font-mono tabular-nums mt-0.5">
                Total: {preview.totalRows} · Valid: {preview.validCount} · Invalid/Duplicate:{' '}
                {preview.invalidCount}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <NeuButton variant="secondary" onClick={() => setPreview(null)}>
                Cancel
              </NeuButton>
              <NeuButton
                variant="primary"
                disabled={busy || preview.validCount === 0}
                onClick={handleConfirmCommit}
              >
                Commit {preview.validCount} Valid Row(s)
              </NeuButton>
            </div>
          </div>

          <div className="overflow-x-auto border border-[#E2E0D8] rounded-[14px]">
            <table className="w-full text-left text-xs">
              <thead className="neu-table-head">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Row</th>
                  <th className="px-3 py-2.5 font-semibold">Validation</th>
                  {preview.expectedColumns.map((col) => (
                    <th key={col} className="px-3 py-2.5 font-semibold font-mono">
                      {col}
                    </th>
                  ))}
                  <th className="px-3 py-2.5 font-semibold">Issues</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E0D8]">
                {preview.rows.map((r) => (
                  <tr
                    key={r.rowNumber}
                    className={r.isValid ? 'bg-[#F8F7F2]' : 'bg-[#E99A96]/25'}
                  >
                    <td className="px-3 py-2 font-mono tabular-nums text-[#242522]">
                      {r.rowNumber}
                    </td>
                    <td className="px-3 py-2">
                      {r.isValid ? (
                        <span className="inline-flex items-center gap-1 text-[#242522] font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Valid
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#242522] font-semibold">
                          <XCircle className="w-3.5 h-3.5" /> Invalid
                        </span>
                      )}
                    </td>
                    {preview.expectedColumns.map((col) => (
                      <td key={col} className="px-3 py-2 text-[#242522]">
                        {r.data[col] || '—'}
                      </td>
                    ))}
                    <td className="px-3 py-2 text-[#242522]">
                      {r.errors.join('; ') || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </NeuCard>
      )}

      {/* Import Audit History */}
      <NeuCard padding="none" className="overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E0D8] text-sm font-bold text-[#242522]">
          Import Execution Log
        </div>
        {data.importJobs.length === 0 ? (
          <NeuEmptyState
            icon={<FileSpreadsheet className="w-5 h-5" />}
            title="No Excel imports committed yet"
            description="Download one of the templates above, populate your academic rows, and upload it to preview validation."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="neu-table-head">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Entity</th>
                  <th className="px-4 py-2.5 font-semibold">Workbook</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Imported Rows</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E0D8]">
                {data.importJobs.map((job) => (
                  <tr key={job.id} className="hover:bg-[#ECEAE3]/45 transition-colors">
                    <td className="px-4 py-2.5 font-semibold text-[#242522]">
                      {job.entityType}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[#777872]">{job.fileName}</td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-[#242522]">
                      {job.status}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#242522]">
                      {job.validRows}/{job.totalRows}
                    </td>
                    <td className="px-4 py-2.5 text-right text-[#777872]">
                      {new Date(job.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </NeuCard>
    </div>
  );
}
