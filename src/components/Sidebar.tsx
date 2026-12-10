import { useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Building2,
  Calendar,
  CalendarDays,
  CalendarRange,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock,
  FileDown,
  FileSpreadsheet,
  GitBranch,
  GraduationCap,
  Grid3X3,
  Layers,
  LayoutDashboard,
  LogOut,
  PlayCircle,
  Settings,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { NavPageId } from '../types/campus.ts';

interface SidebarProps {
  activePage: NavPageId;
  onNavigate: (page: NavPageId) => void;
  onOpenDemoGuide: () => void;
  conflictCount: number;
  userEmail: string;
  onLogout: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

interface NavGroup {
  id: string;
  label: string;
  collapsible?: boolean;
  items: Array<{
    id: NavPageId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    prominent?: boolean;
    badgeCount?: number;
  }>;
}

export function Sidebar({
  activePage,
  onNavigate,
  onOpenDemoGuide,
  conflictCount,
  userEmail,
  onLogout,
  mobileOpen = false,
  onCloseMobile,
}: SidebarProps) {
  const groups: NavGroup[] = [
    {
      id: 'core',
      label: 'Quick Workspace',
      collapsible: false,
      items: [
        { id: 'dashboard', label: 'Dashboard & Quick Start', icon: LayoutDashboard },
        {
          id: 'timetable-management',
          label: 'Timetable Management',
          icon: SlidersHorizontal,
          prominent: true,
        },
        {
          id: 'student-pdf-export',
          label: 'Student PDF Exporter',
          icon: FileDown,
          prominent: true,
        },
        { id: 'editor', label: 'Drag & Drop Editor', icon: Grid3X3 },
        { id: 'copilot', label: 'AI Schedule Copilot', icon: Sparkles },
      ],
    },
    {
      id: 'views',
      label: 'Timetable Views',
      collapsible: true,
      items: [
        { id: 'weekly-timetable', label: 'Weekly Grid', icon: CalendarRange },
        { id: 'monthly-timetable', label: 'Monthly Calendar', icon: CalendarDays },
        { id: 'department-timetable', label: 'By Department', icon: Building2 },
        { id: 'faculty-timetable', label: 'By Faculty', icon: UserCheck },
        { id: 'room-timetable', label: 'By Classroom / Lab', icon: Grid3X3 },
        { id: 'versions', label: 'Version History', icon: GitBranch },
      ],
    },
    {
      id: 'setup',
      label: 'College Setup & Data',
      collapsible: true,
      items: [
        { id: 'departments', label: 'Departments', icon: Building2 },
        { id: 'programs', label: 'Programs', icon: GraduationCap },
        { id: 'groups', label: 'Sections & Batches', icon: Layers },
        { id: 'subjects', label: 'Subjects', icon: BookOpen },
        { id: 'faculty-directory', label: 'Faculty Roster', icon: Users },
        { id: 'faculty-availability', label: 'Faculty Availability', icon: Clock },
        { id: 'faculty-workload', label: 'Faculty Workload', icon: BarChart3 },
        { id: 'rooms', label: 'Rooms & Labs', icon: Wrench },
        { id: 'assignments', label: 'Course Assignments', icon: ClipboardList },
        { id: 'calendar', label: 'Holidays & Events', icon: Calendar },
        { id: 'excel-import', label: 'Excel Bulk Import', icon: FileSpreadsheet },
      ],
    },
    {
      id: 'ops',
      label: 'Operations',
      collapsible: true,
      items: [
        {
          id: 'conflicts',
          label: 'Conflict Check',
          icon: AlertTriangle,
          badgeCount: conflictCount,
        },
        { id: 'reports', label: 'Reports & Exports', icon: ClipboardList },
        { id: 'settings', label: 'Settings & Seed', icon: Settings },
      ],
    },
  ];

  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    views: false,
    setup: false,
    ops: conflictCount > 0,
  });

  const isGroupOpen = (group: NavGroup) => {
    if (!group.collapsible) return true;
    if (group.items.some((item) => item.id === activePage)) return true;
    return !!expandedGroups[group.id];
  };

  const toggleGroup = (id: string) => {
    setExpandedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleNavClick = (page: NavPageId) => {
    onNavigate(page);
    onCloseMobile?.();
  };

  const navContent = (
    <aside className="w-[272px] shrink-0 bg-[#F8F7F2] text-[#242522] flex flex-col border-r border-[#E2E0D8] h-full lg:h-screen lg:sticky lg:top-0 select-none shadow-[4px_0_18px_rgba(154,151,141,0.12)] no-print">
      {/* Brand Lockup + Interactive Demo Launcher */}
      <div className="px-5 py-4 border-b border-[#E2E0D8] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-base font-bold tracking-tight text-[#242522]">CAMPUSGRID</div>
            <div className="text-[11px] text-[#777872] mt-0.5 truncate">
              Academic Scheduling Platform
            </div>
          </div>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="lg:hidden p-1.5 rounded-[10px] neu-btn-secondary text-[#242522] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            onOpenDemoGuide();
            onCloseMobile?.();
          }}
          className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[14px] neu-btn-primary text-xs font-semibold cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <PlayCircle className="w-4 h-4 text-[#242522] shrink-0" />
            <span>How-To Demos</span>
          </span>
          <span className="text-[11px] font-mono text-[#242522]/80">6 Guides</span>
        </button>
      </div>

      {/* Collapsible Navigation Groups */}
      <nav aria-label="Primary Sidebar Navigation" className="flex-1 overflow-y-auto px-3.5 py-4 space-y-4">
        {groups.map((group) => {
          const open = isGroupOpen(group);
          return (
            <div key={group.id}>
              {group.collapsible ? (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 text-[11px] font-semibold tracking-wide text-[#777872] hover:text-[#242522] transition-colors cursor-pointer"
                >
                  <span>{group.label}</span>
                  <span className="flex items-center gap-1.5">
                    {group.id === 'ops' && conflictCount > 0 && (
                      <span className="font-mono text-[10px] font-bold text-[#9C3B36]">
                        {conflictCount}
                      </span>
                    )}
                    {open ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </span>
                </button>
              ) : (
                <div className="px-2.5 pb-1.5 text-[11px] font-semibold tracking-wide text-[#777872]">
                  {group.label}
                </div>
              )}

              {open && (
                <div className="space-y-1 mt-1">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = activePage === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavClick(item.id)}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-[14px] text-[13px] transition-all cursor-pointer ${
                          isActive
                            ? 'bg-[#9BECCE] text-[#242522] font-semibold shadow-[4px_4px_10px_rgba(130,168,153,0.3),-3px_-3px_8px_rgba(255,255,255,0.85)]'
                            : item.prominent
                            ? 'text-[#242522] hover:bg-[#ECEAE3] font-medium'
                            : 'text-[#555650] hover:bg-[#ECEAE3] hover:text-[#242522]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              isActive ? 'text-[#242522]' : 'text-[#777872]'
                            }`}
                          />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                          <span className="font-mono text-[11px] tabular-nums text-[#9C3B36] font-bold shrink-0">
                            {item.badgeCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Admin Footer */}
      <div className="p-3.5 border-t border-[#E2E0D8] bg-[#F2F1EC]/70">
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[14px] neu-surface-sm">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#242522] truncate">{userEmail}</div>
            <div className="text-[11px] text-[#777872]">Administrator</div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            aria-label="Sign out"
            className="p-1.5 rounded-[10px] text-[#777872] hover:text-[#242522] hover:bg-[#EAE8E1] transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:block shrink-0">{navContent}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#242522]/30 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{navContent}</div>
        </div>
      )}
    </>
  );
}
