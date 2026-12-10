import {
  SchedulingDomain,
  SessionPlacement,
  SolverConstraintsInput,
  SolverResult,
} from './domain.ts';
import { scoreTimetable } from './scorer.ts';
import { solveTimetable } from './solver.ts';
import { validateTimetable } from './validator.ts';

export interface RepairRequest {
  unavailableFacultyId?: string;
  unavailableDays?: number[];
  unavailablePeriods?: number[];
  preferAlternativeFaculty?: boolean;
  constraints?: SolverConstraintsInput;
}

export interface RepairOutcome {
  result: SolverResult;
  changedSessionCount: number;
  summary: string[];
}

export function repairTimetable(
  domain: SchedulingDomain,
  currentSessions: SessionPlacement[],
  request: RepairRequest = {}
): RepairOutcome {
  const summary: string[] = [];
  const constraints: SolverConstraintsInput = {
    ...request.constraints,
    preserveLockedSessions: true,
    unavailableFaculty: [
      ...(request.constraints?.unavailableFaculty ?? []),
      ...(request.unavailableFacultyId
        ? [
            {
              facultyId: request.unavailableFacultyId,
              days: request.unavailableDays,
              periods: request.unavailablePeriods,
            },
          ]
        : []),
    ],
  };

  // Validate current sessions under new constraints to isolate affected sessions
  const preValidation = validateTimetable(domain, currentSessions, { constraints });
  if (preValidation.isValid) {
    return {
      result: {
        sessions: currentSessions,
        validation: preValidation,
        score: scoreTimetable(domain, currentSessions),
        diagnostics: {
          status: 'OPTIMAL',
          elapsedMs: 1,
          totalTasks: 0,
          placedTasks: 0,
          lockedPreserved: currentSessions.filter((s) => s.isLocked).length,
          infeasibilityReasons: [],
        },
      },
      changedSessionCount: 0,
      summary: ['Timetable is already valid with zero hard conflicts.'],
    };
  }

  const badSessionKeys = new Set<string>();
  for (const conflict of preValidation.conflicts) {
    for (const sid of conflict.sessionIds) {
      badSessionKeys.add(sid);
    }
  }

  const facultyMap = new Map(domain.faculty.map((f) => [f.id, f]));
  const subjectMap = new Map(domain.subjects.map((s) => [s.id, s]));
  const groupMap = new Map(domain.studentGroups.map((g) => [g.id, g]));

  const workingSessions: SessionPlacement[] = currentSessions.map((s, idx) => ({
    ...s,
    id: s.id ?? `s-${idx}`,
  }));

  // Step 1: Try swapping affected sessions to an alternative qualified & free faculty in the same slot
  let changedCount = 0;
  if (request.preferAlternativeFaculty !== false && request.unavailableFacultyId) {
    for (let i = 0; i < workingSessions.length; i++) {
      const s = workingSessions[i];
      if (s.isLocked) continue;
      const matchesDisruption =
        s.facultyId === request.unavailableFacultyId &&
        (!request.unavailableDays ||
          request.unavailableDays.length === 0 ||
          request.unavailableDays.includes(s.dayOfWeek));
      if (!matchesDisruption) continue;

      const candidateFaculty = domain.faculty.filter((f) => {
        if (!f.isActive || f.id === s.facultyId) return false;
        if (!f.qualifiedSubjectIds.includes(s.subjectId)) return false;
        // Check availability and existing occupancy
        for (let offset = 0; offset < s.duration; offset++) {
          const p = s.startPeriod + offset;
          if (f.availability[`${s.dayOfWeek}:${p}`] === 'UNAVAILABLE') return false;
          const busy = workingSessions.some(
            (other, oIdx) =>
              oIdx !== i &&
              other.facultyId === f.id &&
              other.dayOfWeek === s.dayOfWeek &&
              p >= other.startPeriod &&
              p < other.startPeriod + other.duration
          );
          if (busy) return false;
        }
        const totalAssigned = workingSessions
          .filter((other) => other.facultyId === f.id)
          .reduce((acc, other) => acc + other.duration, 0);
        return totalAssigned + s.duration <= f.maxWeeklyPeriods;
      });

      if (candidateFaculty.length > 0) {
        // Pick least loaded qualified faculty
        candidateFaculty.sort((a, b) => {
          const loadA = workingSessions
            .filter((x) => x.facultyId === a.id)
            .reduce((acc, x) => acc + x.duration, 0);
          const loadB = workingSessions
            .filter((x) => x.facultyId === b.id)
            .reduce((acc, x) => acc + x.duration, 0);
          return loadA - loadB;
        });
        const chosen = candidateFaculty[0];
        const sub = subjectMap.get(s.subjectId);
        const grp = groupMap.get(s.studentGroupId);
        summary.push(
          `Replaced faculty on ${grp?.name ?? ''} · ${sub?.code ?? ''} (Day ${s.dayOfWeek} P${s.startPeriod}) with ${chosen.name}.`
        );
        workingSessions[i] = { ...s, facultyId: chosen.id };
        changedCount += 1;
      }
    }
  }

  const afterSwapCheck = validateTimetable(domain, workingSessions, { constraints });
  if (afterSwapCheck.isValid) {
    return {
      result: {
        sessions: workingSessions,
        validation: afterSwapCheck,
        score: scoreTimetable(domain, workingSessions),
        diagnostics: {
          status: 'OPTIMAL',
          elapsedMs: 5,
          totalTasks: changedCount,
          placedTasks: changedCount,
          lockedPreserved: workingSessions.filter((s) => s.isLocked).length,
          infeasibilityReasons: [],
        },
      },
      changedSessionCount: changedCount,
      summary,
    };
  }

  // Step 2: Lock unaffected non-conflicting sessions temporarily and run solver on remaining disturbed sessions
  const stillBadIds = new Set(afterSwapCheck.conflicts.flatMap((c) => c.sessionIds));
  const temporarilyPinned = workingSessions
    .filter((s) => !stillBadIds.has(s.id ?? ''))
    .map((s) => ({ ...s, isLocked: true, _wasLocked: s.isLocked }));

  const solverResult = solveTimetable(domain, temporarilyPinned, {
    ...constraints,
    preserveLockedSessions: true,
    timeoutMs: 3000,
  });

  // Restore original lock flags
  const restoredSessions = solverResult.sessions.map((s) => {
    const orig = currentSessions.find(
      (c) =>
        c.studentGroupId === s.studentGroupId &&
        c.subjectId === s.subjectId &&
        c.dayOfWeek === s.dayOfWeek &&
        c.startPeriod === s.startPeriod
    );
    return {
      ...s,
      isLocked: orig?.isLocked ?? false,
      lockScope: orig?.lockScope ?? null,
    };
  });

  const movedOrChanged = restoredSessions.filter((s) => {
    const orig = currentSessions.find(
      (c) =>
        c.studentGroupId === s.studentGroupId &&
        c.subjectId === s.subjectId &&
        c.dayOfWeek === s.dayOfWeek &&
        c.startPeriod === s.startPeriod &&
        c.facultyId === s.facultyId &&
        c.roomId === s.roomId
    );
    return !orig;
  }).length;

  summary.push(
    `Minimally adjusted ${movedOrChanged} session(s) while keeping ${
      restoredSessions.length - movedOrChanged
    } unaffected sessions untouched.`
  );
  if (request.unavailableFacultyId) {
    const fac = facultyMap.get(request.unavailableFacultyId);
    summary.unshift(`Applied repair around unavailability for ${fac?.name ?? 'selected faculty'}.`);
  }

  return {
    result: {
      ...solverResult,
      sessions: restoredSessions,
      validation: validateTimetable(domain, restoredSessions, {
        lockedBaseline: currentSessions.filter((s) => s.isLocked),
        constraints,
      }),
    },
    changedSessionCount: movedOrChanged,
    summary,
  };
}
