import { useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Cpu,
  FileDown,
  FileSpreadsheet,
  Grid3X3,
  PlayCircle,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { NavPageId } from '../types/campus.ts';
import { NeuButton, NeuCard } from './ui/NeuPrimitives.tsx';

export interface FeatureDemoTrack {
  id: string;
  title: string;
  subtitle: string;
  targetPage: NavPageId;
  iconName: 'pdf' | 'manage' | 'editor' | 'ai' | 'solver' | 'excel';
  durationLabel: string;
  steps: Array<{
    heading: string;
    detail: string;
    tip?: string;
  }>;
}

export const FEATURE_DEMOS: FeatureDemoTrack[] = [
  {
    id: 'student-pdf',
    title: 'Export Timetable PDFs Directly to Students',
    subtitle: 'Download clean section handouts or share a no-login Student Portal link.',
    targetPage: 'student-pdf-export',
    iconName: 'pdf',
    durationLabel: '30 sec workflow',
    steps: [
      {
        heading: '1. Choose a Section, Semester Pack, or College',
        detail:
          'Select Single Student Section (e.g., AL-III(A), CY-V A), 3rd Semester Pack, 5th Semester Pack, or All Sections at once.',
        tip: 'Use "Section Weekly Handout" for clean 1-page-per-batch PDFs, or "Master Noticeboard" to print all sections side-by-side.',
      },
      {
        heading: '2. Customize Header & Check Live Preview',
        detail:
          'Edit your institute title, effective date (w.e.f 16/11/2026), and student notice footer while watching the live grid update.',
      },
      {
        heading: '3. Download PDF or Copy Direct Student Link',
        detail:
          'Click "Download Student PDF" for instant distribution, or click "Copy Student Link" so students can open their own timetable and download PDFs directly.',
      },
    ],
  },
  {
    id: 'manage-timetable',
    title: 'Manage, Quick-Add & Publish Timetables',
    subtitle: 'Edit sessions in a simple table with instant conflict checking.',
    targetPage: 'timetable-management',
    iconName: 'manage',
    durationLabel: '1 min workflow',
    steps: [
      {
        heading: '1. Filter by Semester, Section, or Day',
        detail:
          'Pick 3rd Sem or 5th Sem and choose a section like AL-III(A) or CY-V A to review every scheduled subject, teacher, and classroom.',
      },
      {
        heading: '2. Add, Reassign, or Lock Any Slot',
        detail:
          'Use the Quick-Add bar to add a new class, or change any row’s Day, Period, Faculty, or Room directly from dropdowns.',
        tip: 'Locked slots stay protected even when you re-run the automatic optimizer.',
      },
      {
        heading: '3. Save Validated Draft & Publish',
        detail:
          'Click "Save Changes" (blocked automatically if any hard conflict exists), then click "Publish to Students" to update the live Student Portal.',
      },
    ],
  },
  {
    id: 'visual-editor',
    title: 'Drag-and-Drop Grid & Bulk Editing',
    subtitle: 'Move classes across the weekly matrix, swap two slots, or bulk-edit.',
    targetPage: 'editor',
    iconName: 'editor',
    durationLabel: '1 min workflow',
    steps: [
      {
        heading: '1. Switch Perspective Anytime',
        detail:
          'Toggle between College, Department, Semester (3rd/5th), Section, Faculty, or Room views in the top toolbar to inspect schedules from any angle.',
      },
      {
        heading: '2. Drag Cards or Swap Two Sessions',
        detail:
          'Drag any unlocked class card onto another day/period, or turn on "Swap Two" and click two sessions to exchange them safely.',
      },
      {
        heading: '3. Multi-Select Bulk Actions',
        detail:
          'Enable "Multi-Select" (or click Select on a day header) to move, reassign faculty, or change rooms for multiple classes at once with Undo/Redo support.',
      },
    ],
  },
  {
    id: 'ai-copilot',
    title: 'Use AI Schedule Copilot in Plain English',
    subtitle: 'Give natural instructions like teacher unavailability or lab rules.',
    targetPage: 'copilot',
    iconName: 'ai',
    durationLabel: '45 sec workflow',
    steps: [
      {
        heading: '1. Click a Sample Prompt or Type Your Own',
        detail:
          'Try: "Do not schedule Prof. Neha Sharma on Wednesday" or "Dr. Nidhi Singh is unavailable on Thursday."',
      },
      {
        heading: '2. Inspect the Verified Proposal',
        detail:
          'CAMPUSGRID AI translates your request into exact IDs, runs the mathematical solver, and verifies zero conflicts before showing a preview.',
      },
      {
        heading: '3. Approve & Open in Editor',
        detail:
          'Nothing changes until you click "Approve & Open in Editor" — or discard the draft anytime.',
      },
    ],
  },
  {
    id: 'auto-solver',
    title: 'Auto-Generate Entire College Timetable',
    subtitle: 'Solve all 10 sections (3rd & 5th Sem), shared faculty, and labs together.',
    targetPage: 'dashboard',
    iconName: 'solver',
    durationLabel: '15 sec workflow',
    steps: [
      {
        heading: '1. Verify Course Assignments',
        detail:
          'Confirm each section’s weekly hours and lab block patterns in College Setup → Course Assignments.',
      },
      {
        heading: '2. Click "Generate Timetable"',
        detail:
          'Use the top-right button anytime to run the solver across 3rd & 5th Sem AIML and Cyber Security simultaneously.',
        tip: 'Practical labs automatically avoid crossing the 11:50–12:30 Lunch recess.',
      },
      {
        heading: '3. Compare Versions & Publish',
        detail:
          'Review Quality Score and Workload Balance, then publish when ready.',
      },
    ],
  },
  {
    id: 'excel-import',
    title: 'Bulk Import Excel & Faculty Availability',
    subtitle: 'Upload college catalogs from Excel templates in minutes.',
    targetPage: 'excel-import',
    iconName: 'excel',
    durationLabel: '2 min workflow',
    steps: [
      {
        heading: '1. Download Pre-Formatted .xlsx Template',
        detail:
          'Choose Departments, Faculty, Subjects, Rooms, or Course Assignments and download the matching spreadsheet.',
      },
      {
        heading: '2. Upload & Preview Validation',
        detail:
          'Upload your filled Excel sheet to see row-by-row validation before committing to PostgreSQL.',
      },
      {
        heading: '3. Set Faculty Preferred/Blocked Periods',
        detail:
          'Visit College Setup → Faculty Availability to click slots between Available, Preferred, and Unavailable.',
      },
    ],
  },
];

function DemoIcon({ name, className }: { name: FeatureDemoTrack['iconName']; className?: string }) {
  switch (name) {
    case 'pdf':
      return <FileDown className={className} />;
    case 'manage':
      return <SlidersHorizontal className={className} />;
    case 'editor':
      return <Grid3X3 className={className} />;
    case 'ai':
      return <Sparkles className={className} />;
    case 'solver':
      return <Cpu className={className} />;
    case 'excel':
      return <FileSpreadsheet className={className} />;
  }
}

interface DemoGuideModalProps {
  isOpen: boolean;
  initialDemoId?: string | null;
  onClose: () => void;
  onLaunchDemo: (demo: FeatureDemoTrack) => void;
}

export function DemoGuideModal({
  isOpen,
  initialDemoId,
  onClose,
  onLaunchDemo,
}: DemoGuideModalProps) {
  const [selectedId, setSelectedId] = useState<string>(initialDemoId || FEATURE_DEMOS[0].id);

  if (!isOpen) return null;

  const activeDemo = FEATURE_DEMOS.find((d) => d.id === selectedId) ?? FEATURE_DEMOS[0];

  return (
    <div className="fixed inset-0 z-50 bg-[#242522]/30 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="neu-container max-w-4xl w-full overflow-hidden">
        {/* Modal Header */}
        <div className="bg-[#F8F7F2] border-b border-[#E2E0D8] px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-[12px] bg-[#9BECCE] flex items-center justify-center shrink-0">
              <PlayCircle className="w-5 h-5 text-[#242522]" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[#242522]">
                CAMPUSGRID Interactive Feature Guide & Live Demos
              </h2>
              <p className="text-xs text-[#777872]">
                Select any workflow below to view step-by-step instructions and try it live
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-[12px] neu-btn-secondary text-[#242522] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 md:grid-cols-3 min-h-[420px]">
          {/* Left Feature List */}
          <div className="border-b md:border-b-0 md:border-r border-[#E2E0D8] p-3.5 space-y-2 bg-[#F2F1EC]/70">
            {FEATURE_DEMOS.map((demo) => {
              const isSelected = demo.id === activeDemo.id;
              return (
                <button
                  key={demo.id}
                  type="button"
                  onClick={() => setSelectedId(demo.id)}
                  className={`w-full text-left p-3 rounded-[14px] transition-all cursor-pointer ${
                    isSelected ? 'neu-chip-selected' : 'neu-surface-sm hover:bg-white'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-[#242522]">
                    <DemoIcon name={demo.iconName} className="w-4 h-4 text-[#242522] shrink-0" />
                    <span className="line-clamp-1">{demo.title}</span>
                  </div>
                  <div className="mt-1 text-[11px] line-clamp-2 text-[#555650]">
                    {demo.subtitle}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Walkthrough Steps */}
          <div className="md:col-span-2 p-6 flex flex-col justify-between bg-[#F8F7F2]">
            <div className="space-y-4">
              <div className="pb-3 border-b border-[#E2E0D8]">
                <div className="text-[11px] font-mono text-[#777872] font-semibold">
                  Guided Walkthrough · {activeDemo.durationLabel}
                </div>
                <h3 className="text-lg font-bold text-[#242522] mt-0.5">{activeDemo.title}</h3>
              </div>

              <div className="space-y-3">
                {activeDemo.steps.map((step, i) => (
                  <NeuCard key={i} variant="subtle" padding="sm" className="space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#242522]">
                      <CheckCircle2 className="w-4 h-4 text-[#242522] shrink-0" />
                      <span>{step.heading}</span>
                    </div>
                    <p className="text-xs text-[#777872] leading-relaxed pl-6">{step.detail}</p>
                    {step.tip && (
                      <div className="ml-6 mt-1.5 text-[11px] text-[#242522] bg-[#A5E5CF]/45 border border-[#A5E5CF] rounded-[10px] px-2.5 py-1.5">
                        Tip: {step.tip}
                      </div>
                    )}
                  </NeuCard>
                ))}
              </div>
            </div>

            <div className="pt-5 mt-5 border-t border-[#E2E0D8] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-[#777872]">
                <CalendarDays className="w-4 h-4 text-[#777872]" />
                <span>Works with live SIRT Bhopal 3rd & 5th Sem data</span>
              </div>
              <NeuButton variant="primary" onClick={() => onLaunchDemo(activeDemo)}>
                <span>Try This Feature Live</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#242522]" />
              </NeuButton>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface ActiveDemoBannerProps {
  demo: FeatureDemoTrack;
  onNextFeature: () => void;
  onDismiss: () => void;
}

export function ActiveDemoBanner({ demo, onNextFeature, onDismiss }: ActiveDemoBannerProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const currentStep = demo.steps[stepIdx] ?? demo.steps[0];

  return (
    <NeuCard
      variant="raised"
      padding="sm"
      className="mb-5 border-[#A5E5CF] flex flex-wrap items-center justify-between gap-3 no-print"
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
        <span className="w-9 h-9 rounded-[12px] bg-[#9BECCE] flex items-center justify-center shrink-0">
          <PlayCircle className="w-5 h-5 text-[#242522]" />
        </span>
        <div className="min-w-0">
          <div className="text-[11px] font-mono text-[#777872] font-semibold">
            Live Guide · {demo.title} (Step {stepIdx + 1}/{demo.steps.length})
          </div>
          <div className="text-xs font-bold text-[#242522] mt-0.5">{currentStep.heading}</div>
          <div className="text-[11px] text-[#777872] truncate max-w-2xl">{currentStep.detail}</div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 text-xs">
        {stepIdx < demo.steps.length - 1 ? (
          <NeuButton
            variant="primary"
            size="sm"
            onClick={() => setStepIdx((i) => Math.min(demo.steps.length - 1, i + 1))}
          >
            Next Step
          </NeuButton>
        ) : (
          <NeuButton
            variant="primary"
            size="sm"
            onClick={() => {
              setStepIdx(0);
              onNextFeature();
            }}
          >
            All Demos
          </NeuButton>
        )}
        <NeuButton variant="secondary" size="sm" onClick={onDismiss}>
          Close Guide
        </NeuButton>
      </div>
    </NeuCard>
  );
}
