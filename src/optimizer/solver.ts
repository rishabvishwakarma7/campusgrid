import {
  CourseRequirement,
  RoomDef,
  SchedulingDomain,
  SessionPlacement,
  SessionType,
  SolverConstraintsInput,
  SolverResult,
} from './domain.ts';
import { scoreTimetable } from './scorer.ts';
import { validateTimetable } from './validator.ts';

interface TaskItem {
  taskKey: string;
  courseAssignmentId: string;
  studentGroupId: string;
  subjectId: string;
  facultyId: string;
  duration: number;
  sessionType: SessionType;
  preferredRoomType: string;
  requiredEquipment: string[];
  requiredCapacity: number;
}

interface CandidateSlot {
  dayOfWeek: number;
  startPeriod: number;
  roomId: string;
  preferenceWeight: number;
}

function seededRandom(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function getConsecutiveTeachingBlocks(
  domain: SchedulingDomain,
  duration: number,
  constraints?: SolverConstraintsInput
): Array<{ dayOfWeek: number; startPeriod: number }> {
  const slotsByPeriod = new Map(domain.timeSlots.map((t) => [t.periodNumber, t]));
  const sortedPeriods = [...domain.timeSlots]
    .sort((a, b) => a.periodNumber - b.periodNumber)
    .map((t) => t.periodNumber);

  const result: Array<{ dayOfWeek: number; startPeriod: number }> = [];
  for (const day of domain.workingDays) {
    for (const startP of sortedPeriods) {
      let valid = true;
      for (let offset = 0; offset < duration; offset++) {
        const p = startP + offset;
        const slot = slotsByPeriod.get(p);
        if (!slot || slot.isBreak) {
          valid = false;
          break;
        }
        if (constraints?.keepSaturdayAfternoonFree && day === 6 && slot.isAfternoon) {
          valid = false;
          break;
        }
        if (
          constraints?.blockedSlots?.some(
            (b) => b.dayOfWeek === day && b.periods.includes(p)
          )
        ) {
          valid = false;
          break;
        }
      }
      if (valid) {
        result.push({ dayOfWeek: day, startPeriod: startP });
      }
    }
  }
  return result;
}

function isRoomSuitable(room: RoomDef, task: TaskItem): boolean {
  if (!room.isAvailable) return false;
  if (room.capacity < task.requiredCapacity) return false;
  if (task.sessionType === 'PRACTICAL') {
    const isLab = room.roomType === 'COMPUTER_LAB' || room.roomType === 'SPECIALIZED_LAB';
    if (!isLab) return false;
    if (task.preferredRoomType !== 'CLASSROOM' && room.roomType !== task.preferredRoomType) {
      return false;
    }
  } else if (task.preferredRoomType === 'SEMINAR_ROOM' && room.roomType !== 'SEMINAR_ROOM') {
    return false;
  } else if (
    task.sessionType === 'THEORY' &&
    room.roomType !== 'CLASSROOM' &&
    room.roomType !== 'SEMINAR_ROOM'
  ) {
    return false;
  }
  if (task.requiredEquipment.length > 0) {
    for (const eq of task.requiredEquipment) {
      if (!room.equipment.includes(eq)) return false;
    }
  }
  return true;
}

export function solveTimetable(
  domain: SchedulingDomain,
  existingSessions: SessionPlacement[] = [],
  constraints: SolverConstraintsInput = {}
): SolverResult {
  const startTime = Date.now();
  const timeoutMs = constraints.timeoutMs ?? 4500;
  const rng = seededRandom((constraints.variantSeed ?? 1) * 97 + 13);

  const groupMap = new Map(domain.studentGroups.map((g) => [g.id, g]));
  const subjectMap = new Map(domain.subjects.map((s) => [s.id, s]));
  const facultyMap = new Map(domain.faculty.map((f) => [f.id, f]));

  const preserveLocked = constraints.preserveLockedSessions !== false;
  const lockedSessions: SessionPlacement[] = preserveLocked
    ? existingSessions.filter((s) => s.isLocked)
    : [];

  // Filter course assignments by scope
  const scopedAssignments: CourseRequirement[] = domain.courseAssignments.filter((ca) => {
    const grp = groupMap.get(ca.studentGroupId);
    if (!grp) return false;
    if (constraints.scope === 'GROUP' && constraints.targetGroupId) {
      return ca.studentGroupId === constraints.targetGroupId;
    }
    if (constraints.scope === 'DEPARTMENT' && constraints.targetDepartmentId) {
      return grp.departmentId === constraints.targetDepartmentId;
    }
    return true;
  });

  // Also preserve out-of-scope sessions from existingSessions so college-wide resource locks remain intact
  const outOfScopePreserved: SessionPlacement[] =
    constraints.scope && constraints.scope !== 'ENTIRE_COLLEGE'
      ? existingSessions.filter((s) => {
          if (s.isLocked) return false; // already in lockedSessions
          const grp = groupMap.get(s.studentGroupId);
          if (constraints.scope === 'GROUP' && constraints.targetGroupId) {
            return s.studentGroupId !== constraints.targetGroupId;
          }
          if (constraints.scope === 'DEPARTMENT' && constraints.targetDepartmentId) {
            return grp?.departmentId !== constraints.targetDepartmentId;
          }
          return false;
        })
      : [];

  const fixedSessions = [...lockedSessions, ...outOfScopePreserved];

  // Build tasks from scopedAssignments, subtracting already-fixed sessions
  const tasks: TaskItem[] = [];
  const fixedHoursByAssignment = new Map<string, number>();
  for (const fs of fixedSessions) {
    const key = `${fs.studentGroupId}:${fs.subjectId}`;
    fixedHoursByAssignment.set(key, (fixedHoursByAssignment.get(key) ?? 0) + fs.duration);
  }

  for (const ca of scopedAssignments) {
    const grp = groupMap.get(ca.studentGroupId);
    const sub = subjectMap.get(ca.subjectId);
    if (!grp || !sub) continue;

    let remaining = ca.periodsPerWeek - (fixedHoursByAssignment.get(`${ca.studentGroupId}:${ca.subjectId}`) ?? 0);
    if (remaining <= 0) continue;

    const pattern =
      sub.sessionType === 'PRACTICAL' && constraints.labBlockDuration && constraints.labBlockDuration >= 2
        ? Array.from(
            { length: Math.floor(ca.periodsPerWeek / constraints.labBlockDuration) },
            () => constraints.labBlockDuration!
          )
        : ca.sessionPattern;

    let blockIdx = 0;
    for (const dur of pattern) {
      if (remaining <= 0) break;
      const actualDur = Math.min(dur, remaining);
      tasks.push({
        taskKey: `${ca.id}-${blockIdx++}`,
        courseAssignmentId: ca.id,
        studentGroupId: ca.studentGroupId,
        subjectId: ca.subjectId,
        facultyId: ca.facultyId,
        duration: actualDur,
        sessionType: sub.sessionType,
        preferredRoomType: ca.preferredRoomType || sub.preferredRoomType,
        requiredEquipment:
          ca.requiredEquipment.length > 0 ? ca.requiredEquipment : sub.requiredEquipment,
        requiredCapacity: grp.studentCount,
      });
      remaining -= actualDur;
    }
    while (remaining > 0) {
      const dur = sub.sessionType === 'PRACTICAL' && remaining >= 2 ? 2 : 1;
      tasks.push({
        taskKey: `${ca.id}-rem-${blockIdx++}`,
        courseAssignmentId: ca.id,
        studentGroupId: ca.studentGroupId,
        subjectId: ca.subjectId,
        facultyId: ca.facultyId,
        duration: dur,
        sessionType: sub.sessionType,
        preferredRoomType: ca.preferredRoomType || sub.preferredRoomType,
        requiredEquipment:
          ca.requiredEquipment.length > 0 ? ca.requiredEquipment : sub.requiredEquipment,
        requiredCapacity: grp.studentCount,
      });
      remaining -= dur;
    }
  }

  // Track occupied resources
  const facBusy = new Set<string>();
  const grpBusy = new Set<string>();
  const rmBusy = new Set<string>();
  const facTotal = new Map<string, number>();

  const markOccupancy = (s: SessionPlacement, add: boolean) => {
    for (let offset = 0; offset < s.duration; offset++) {
      const p = s.startPeriod + offset;
      const fk = `${s.facultyId}:${s.dayOfWeek}:${p}`;
      const gk = `${s.studentGroupId}:${s.dayOfWeek}:${p}`;
      const rk = `${s.roomId}:${s.dayOfWeek}:${p}`;
      if (add) {
        facBusy.add(fk);
        grpBusy.add(gk);
        rmBusy.add(rk);
      } else {
        facBusy.delete(fk);
        grpBusy.delete(gk);
        rmBusy.delete(rk);
      }
    }
    facTotal.set(s.facultyId, (facTotal.get(s.facultyId) ?? 0) + (add ? s.duration : -s.duration));
  };

  for (const fs of fixedSessions) {
    markOccupancy(fs, true);
  }

  // Precompute candidate lists per task
  const taskCandidates = new Map<string, CandidateSlot[]>();
  const infeasibilityReasons: string[] = [];

  for (const task of tasks) {
    const blocks = getConsecutiveTeachingBlocks(domain, task.duration, constraints);
    const rooms = domain.rooms.filter((r) => isRoomSuitable(r, task));
    const fac = facultyMap.get(task.facultyId);

    const candidates: CandidateSlot[] = [];
    for (const blk of blocks) {
      let facOk = true;
      let prefScore = 0;
      for (let offset = 0; offset < task.duration; offset++) {
        const p = blk.startPeriod + offset;
        const avail = fac?.availability[`${blk.dayOfWeek}:${p}`] ?? 'AVAILABLE';
        const extraUnavail = constraints.unavailableFaculty?.some(
          (u) =>
            u.facultyId === task.facultyId &&
            (!u.days || u.days.length === 0 || u.days.includes(blk.dayOfWeek)) &&
            (!u.periods || u.periods.length === 0 || u.periods.includes(p))
        );
        if (avail === 'UNAVAILABLE' || extraUnavail) {
          facOk = false;
          break;
        }
        if (avail === 'PREFERRED') prefScore += 2;
      }
      if (!facOk) continue;

      if (constraints.preferredDays && constraints.preferredDays.includes(blk.dayOfWeek)) {
        prefScore += 2;
      }

      for (const room of rooms) {
        candidates.push({
          dayOfWeek: blk.dayOfWeek,
          startPeriod: blk.startPeriod,
          roomId: room.id,
          preferenceWeight: prefScore + (room.departmentId === groupMap.get(task.studentGroupId)?.departmentId ? 1 : 0),
        });
      }
    }

    if (candidates.length === 0) {
      const sub = subjectMap.get(task.subjectId);
      const grp = groupMap.get(task.studentGroupId);
      infeasibilityReasons.push(
        `No valid time/room slot exists for ${grp?.name ?? ''} · ${sub?.code ?? ''} (${fac?.name ?? ''}, ${task.preferredRoomType}, cap >= ${task.requiredCapacity}).`
      );
    }

    // Shuffle slightly with variantSeed while biasing preferenceWeight
    candidates.sort((a, b) => b.preferenceWeight - a.preferenceWeight || rng() - 0.5);
    taskCandidates.set(task.taskKey, candidates);
  }

  // Order tasks: Practicals (duration >= 2) and most constrained (MRV) first
  const orderedTasks = [...tasks].sort((a, b) => {
    if (b.duration !== a.duration) return b.duration - a.duration;
    const lenA = taskCandidates.get(a.taskKey)?.length ?? 0;
    const lenB = taskCandidates.get(b.taskKey)?.length ?? 0;
    return lenA - lenB;
  });

  const canPlace = (task: TaskItem, cand: CandidateSlot): boolean => {
    const fac = facultyMap.get(task.facultyId);
    const currentFacTotal = facTotal.get(task.facultyId) ?? 0;
    if (fac && currentFacTotal + task.duration > fac.maxWeeklyPeriods) return false;

    for (let offset = 0; offset < task.duration; offset++) {
      const p = cand.startPeriod + offset;
      if (facBusy.has(`${task.facultyId}:${cand.dayOfWeek}:${p}`)) return false;
      if (grpBusy.has(`${task.studentGroupId}:${cand.dayOfWeek}:${p}`)) return false;
      if (rmBusy.has(`${cand.roomId}:${cand.dayOfWeek}:${p}`)) return false;
    }
    return true;
  };

  // Backtracking solver with forward-checking & dynamic subject spread preference
  const placedMap = new Map<string, SessionPlacement>();
  let timedOut = false;
  let backtrackSteps = 0;
  const MAX_STEPS = 40000;

  const subjectDaysUsed = new Map<string, Set<number>>();
  for (const fs of fixedSessions) {
    const k = `${fs.studentGroupId}:${fs.subjectId}`;
    const set = subjectDaysUsed.get(k) ?? new Set<number>();
    set.add(fs.dayOfWeek);
    subjectDaysUsed.set(k, set);
  }

  function solveRec(index: number): boolean {
    if (index >= orderedTasks.length) return true;
    if (Date.now() - startTime > timeoutMs || backtrackSteps > MAX_STEPS) {
      timedOut = true;
      return false;
    }
    backtrackSteps++;

    const task = orderedTasks[index];
    const cands = taskCandidates.get(task.taskKey) ?? [];
    const usedDays = subjectDaysUsed.get(`${task.studentGroupId}:${task.subjectId}`) ?? new Set<number>();

    // Prefer days where this subject is not already scheduled
    const prioritized = [...cands].sort((a, b) => {
      const aSpread = usedDays.has(a.dayOfWeek) ? 0 : 10;
      const bSpread = usedDays.has(b.dayOfWeek) ? 0 : 10;
      return bSpread + b.preferenceWeight - (aSpread + a.preferenceWeight);
    });

    for (const cand of prioritized) {
      if (!canPlace(task, cand)) continue;

      const placement: SessionPlacement = {
        courseAssignmentId: task.courseAssignmentId,
        studentGroupId: task.studentGroupId,
        subjectId: task.subjectId,
        facultyId: task.facultyId,
        roomId: cand.roomId,
        dayOfWeek: cand.dayOfWeek,
        startPeriod: cand.startPeriod,
        duration: task.duration,
        sessionType: task.sessionType,
        isLocked: false,
      };

      markOccupancy(placement, true);
      const hadDay = usedDays.has(cand.dayOfWeek);
      usedDays.add(cand.dayOfWeek);
      subjectDaysUsed.set(`${task.studentGroupId}:${task.subjectId}`, usedDays);
      placedMap.set(task.taskKey, placement);

      if (solveRec(index + 1)) return true;

      // Backtrack
      placedMap.delete(task.taskKey);
      if (!hadDay) usedDays.delete(cand.dayOfWeek);
      markOccupancy(placement, false);

      if (timedOut) return false;
    }

    return false;
  }

  let solvedAll = infeasibilityReasons.length === 0 ? solveRec(0) : false;

  // Greedy fallback if full backtrack timed out or hit local conflict so we can report exact unplaced tasks
  if (!solvedAll) {
    placedMap.clear();
    // Reset occupancy to fixedSessions only
    facBusy.clear();
    grpBusy.clear();
    rmBusy.clear();
    facTotal.clear();
    for (const fs of fixedSessions) markOccupancy(fs, true);

    for (const task of orderedTasks) {
      const cands = taskCandidates.get(task.taskKey) ?? [];
      const usedDays = subjectDaysUsed.get(`${task.studentGroupId}:${task.subjectId}`) ?? new Set<number>();
      const prioritized = [...cands].sort((a, b) => {
        const aSpread = usedDays.has(a.dayOfWeek) ? 0 : 10;
        const bSpread = usedDays.has(b.dayOfWeek) ? 0 : 10;
        return bSpread + b.preferenceWeight - (aSpread + a.preferenceWeight);
      });
      let placed = false;
      for (const cand of prioritized) {
        if (canPlace(task, cand)) {
          const placement: SessionPlacement = {
            courseAssignmentId: task.courseAssignmentId,
            studentGroupId: task.studentGroupId,
            subjectId: task.subjectId,
            facultyId: task.facultyId,
            roomId: cand.roomId,
            dayOfWeek: cand.dayOfWeek,
            startPeriod: cand.startPeriod,
            duration: task.duration,
            sessionType: task.sessionType,
            isLocked: false,
          };
          markOccupancy(placement, true);
          usedDays.add(cand.dayOfWeek);
          placedMap.set(task.taskKey, placement);
          placed = true;
          break;
        }
      }
      if (!placed) {
        const sub = subjectMap.get(task.subjectId);
        const grp = groupMap.get(task.studentGroupId);
        const fac = facultyMap.get(task.facultyId);
        const msg = `Could not place ${grp?.name ?? ''} · ${sub?.code ?? ''} (${task.duration}p, ${fac?.name ?? ''}) without violating hard constraints.`;
        if (!infeasibilityReasons.includes(msg)) infeasibilityReasons.push(msg);
      }
    }
    solvedAll = placedMap.size === orderedTasks.length;
  }

  // Local Search Soft-Constraint Optimization Pass (Hill Climbing over non-locked placed sessions)
  const mutablePlacements = Array.from(placedMap.entries());
  if (solvedAll && mutablePlacements.length > 0 && Date.now() - startTime < timeoutMs - 400) {
    let bestScore = scoreTimetable(domain, [
      ...fixedSessions,
      ...mutablePlacements.map(([, p]) => p),
    ]).totalScore;

    const maxLocalIter = Math.min(180, mutablePlacements.length * 4);
    for (let iter = 0; iter < maxLocalIter; iter++) {
      if (Date.now() - startTime > timeoutMs - 150) break;
      const idx = Math.floor(rng() * mutablePlacements.length);
      const [taskKey, current] = mutablePlacements[idx];
      const task = orderedTasks.find((t) => t.taskKey === taskKey);
      const cands = taskCandidates.get(taskKey) ?? [];
      if (!task || cands.length <= 1) continue;

      const cand = cands[Math.floor(rng() * Math.min(cands.length, 15))];
      if (
        cand.dayOfWeek === current.dayOfWeek &&
        cand.startPeriod === current.startPeriod &&
        cand.roomId === current.roomId
      ) {
        continue;
      }

      markOccupancy(current, false);
      if (canPlace(task, cand)) {
        const candidatePlacement: SessionPlacement = {
          ...current,
          dayOfWeek: cand.dayOfWeek,
          startPeriod: cand.startPeriod,
          roomId: cand.roomId,
        };
        markOccupancy(candidatePlacement, true);
        mutablePlacements[idx] = [taskKey, candidatePlacement];
        const newScore = scoreTimetable(domain, [
          ...fixedSessions,
          ...mutablePlacements.map(([, p]) => p),
        ]).totalScore;
        if (newScore >= bestScore) {
          bestScore = newScore;
        } else {
          // revert
          markOccupancy(candidatePlacement, false);
          markOccupancy(current, true);
          mutablePlacements[idx] = [taskKey, current];
        }
      } else {
        markOccupancy(current, true);
      }
    }
  }

  const finalSessions = [...fixedSessions, ...mutablePlacements.map(([, p]) => p)];
  const validation = validateTimetable(domain, finalSessions, {
    lockedBaseline: lockedSessions,
    constraints,
  });
  const score = scoreTimetable(domain, finalSessions);

  const status = timedOut
    ? 'TIMEOUT'
    : validation.isValid
    ? 'OPTIMAL'
    : solvedAll
    ? 'FEASIBLE'
    : 'INFEASIBLE';

  return {
    sessions: finalSessions,
    validation,
    score,
    diagnostics: {
      status,
      elapsedMs: Date.now() - startTime,
      totalTasks: orderedTasks.length,
      placedTasks: mutablePlacements.length,
      lockedPreserved: lockedSessions.length,
      infeasibilityReasons,
    },
  };
}

export function generateAlternatives(
  domain: SchedulingDomain,
  existingSessions: SessionPlacement[] = [],
  constraints: SolverConstraintsInput = {},
  count = 3
): SolverResult[] {
  const results: SolverResult[] = [];
  for (let i = 0; i < count; i++) {
    const res = solveTimetable(domain, existingSessions, {
      ...constraints,
      variantSeed: (constraints.variantSeed ?? 1) + i * 31,
      timeoutMs: Math.min(constraints.timeoutMs ?? 3000, 2200),
    });
    results.push(res);
  }
  return results.sort((a, b) => {
    if (a.validation.isValid !== b.validation.isValid) {
      return a.validation.isValid ? -1 : 1;
    }
    return b.score.totalScore - a.score.totalScore;
  });
}
