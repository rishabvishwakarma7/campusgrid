import {
  CalendarClock,
  CheckCircle2,
  GraduationCap,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { NeuAlert, NeuButton, NeuCard } from './ui/NeuPrimitives.tsx';

interface LoginScreenProps {
  onOpenStudentPortal: () => void;
}

export function LoginScreen({ onOpenStudentPortal }: LoginScreenProps) {
  const { signInWithGoogle, authError } = useAuth();

  return (
    <div className="min-h-screen neu-canvas text-[#242522] flex flex-col lg:flex-row">
      {/* Left Narrative & Institutional Overview */}
      <div className="flex-1 flex flex-col justify-between p-6 sm:p-10 lg:p-16 border-b lg:border-b-0 lg:border-r border-[#E2E0D8]">
        <div>
          <div className="text-xl font-extrabold tracking-tight text-[#242522]">CAMPUSGRID</div>
          <p className="mt-1 text-sm text-[#777872] font-medium">
            Smarter Scheduling. Better Academic Management.
          </p>
        </div>

        <div className="max-w-2xl my-10">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#242522] leading-[1.15] [text-wrap:balance]">
            Centralized academic timetable control, mathematical optimization, and direct student PDF delivery.
          </h1>
          <p className="mt-4 text-[#777872] text-[15px] leading-relaxed">
            Manage 3rd and 5th semester scheduling across departments, laboratories, shared faculty, and monthly academic calendars from one calm, tactile control center.
          </p>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <NeuCard variant="raised" padding="sm" className="space-y-2">
              <div className="flex items-center gap-2.5 text-sm font-bold text-[#242522]">
                <span className="w-8 h-8 rounded-[10px] bg-[#9BECCE] flex items-center justify-center shrink-0">
                  <CalendarClock className="w-4 h-4 text-[#242522]" />
                </span>
                <span>Full Manual Control Center</span>
              </div>
              <p className="text-xs text-[#777872] leading-relaxed">
                Drag-and-drop sessions, bulk move department blocks, swap slots, and lock protected assignments.
              </p>
            </NeuCard>

            <NeuCard variant="raised" padding="sm" className="space-y-2">
              <div className="flex items-center gap-2.5 text-sm font-bold text-[#242522]">
                <span className="w-8 h-8 rounded-[10px] bg-[#9BECCE] flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-[#242522]" />
                </span>
                <span>AI Schedule Copilot</span>
              </div>
              <p className="text-xs text-[#777872] leading-relaxed">
                Translate natural-language scheduling instructions into verified constraint-solver proposals.
              </p>
            </NeuCard>

            <NeuCard variant="raised" padding="sm" className="space-y-2">
              <div className="flex items-center gap-2.5 text-sm font-bold text-[#242522]">
                <span className="w-8 h-8 rounded-[10px] bg-[#A5E5CF] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4 text-[#242522]" />
                </span>
                <span>Zero-Conflict Guarantee</span>
              </div>
              <p className="text-xs text-[#777872] leading-relaxed">
                Every manual edit and solver run is independently verified against 12 hard academic constraints.
              </p>
            </NeuCard>

            <NeuCard variant="raised" padding="sm" className="space-y-2">
              <div className="flex items-center gap-2.5 text-sm font-bold text-[#242522]">
                <span className="w-8 h-8 rounded-[10px] bg-[#9BECCE] flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4 text-[#242522]" />
                </span>
                <span>Direct Student PDF & Portal</span>
              </div>
              <p className="text-xs text-[#777872] leading-relaxed">
                Export formatted section handouts or let students view and download published PDFs directly.
              </p>
            </NeuCard>
          </div>
        </div>

        <div className="text-xs text-[#777872]">
          CAMPUSGRID Enterprise Academic Scheduling Platform
        </div>
      </div>

      {/* Right Administrator Sign-In & Direct Student Portal Card */}
      <div className="w-full lg:w-[500px] flex items-center justify-center p-6 sm:p-10 lg:p-12">
        <div className="w-full max-w-sm space-y-5">
          <NeuCard variant="container" padding="lg">
            <div className="flex items-center gap-2.5 text-[#242522]">
              <span className="w-9 h-9 rounded-[12px] bg-[#9BECCE] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5 text-[#242522]" />
              </span>
              <h2 className="text-lg font-bold tracking-tight">Administrator Sign-In</h2>
            </div>
            <p className="mt-3 text-sm text-[#777872] leading-relaxed">
              Sign in with your authorized Google administrator account to manage college timetables and publish updates.
            </p>

            {authError && (
              <div className="mt-4">
                <NeuAlert tone="error">{authError}</NeuAlert>
              </div>
            )}

            <NeuButton
              variant="primary"
              size="lg"
              onClick={signInWithGoogle}
              className="mt-6 w-full"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#242522"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#242522"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#242522"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#242522"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>Continue with Google</span>
            </NeuButton>

            <div className="mt-6 pt-5 border-t border-[#E2E0D8] text-xs text-[#777872] space-y-1">
              <div>PostgreSQL Cloud SQL persistence</div>
              <div>Role: College Timetable Administrator</div>
            </div>
          </NeuCard>

          <NeuCard variant="raised" padding="sm" className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-[#242522]">Are you a student?</div>
              <div className="text-[11px] text-[#777872] mt-0.5">
                View 3rd & 5th Sem schedule & download PDF
              </div>
            </div>
            <NeuButton variant="secondary" size="sm" onClick={onOpenStudentPortal}>
              <GraduationCap className="w-4 h-4 text-[#242522]" />
              <span>Student Portal</span>
            </NeuButton>
          </NeuCard>
        </div>
      </div>
    </div>
  );
}
