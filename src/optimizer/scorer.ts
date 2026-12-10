import { SchedulingDomain, ScoreBreakdown, SessionPlacement } from './domain.ts';

export function scoreTimetable(
  domain: SchedulingDomain,
  sessions: SessionPlacement[]
): ScoreBreakdown {
  const facultyPeriodMap = new Map<string, number>();
  const facultyScheduleByDay = new Map<string, number[]>(); // `${facId}:${day}` -> periods
  const groupScheduleByDay = new Map<string, number[]>(); // `${grpId}:${day}` -> periods
  const groupSubjectDays = new Map<string, Set<number>>(); // `${grpId}:${subjectId}` -> days

  let preferredSlotMatches = 0;
  let totalScheduledPeriods = 0;

  const facultyMap = new Map(domain.faculty.map((f) => [f.id, f]));

  for (const s of sessions) {
    totalScheduledPeriods += s.duration;
    facultyPeriodMap.set(s.facultyId, (facultyPeriodMap.get(s.facultyId) ?? 0) + s.duration);

    const fac = facultyMap.get(s.facultyId);
    for (let offset = 0; offset < s.duration; offset++) {
      const p = s.startPeriod + offset;
      const fk = `${s.facultyId}:${s.dayOfWeek}`;
      const gk = `${s.studentGroupId}:${s.dayOfWeek}`;
      facultyScheduleByDay.set(fk, [...(facultyScheduleByDay.get(fk) ?? []), p]);
      groupScheduleByDay.set(gk, [...(groupScheduleByDay.get(gk) ?? []), p]);

      if (fac?.availability[`${s.dayOfWeek}:${p}`] === 'PREFERRED') {
        preferredSlotMatches += 1;
      }
    }

    const gsk = `${s.studentGroupId}:${s.subjectId}`;
    const daySet = groupSubjectDays.get(gsk) ?? new Set<number>();
    daySet.add(s.dayOfWeek);
    groupSubjectDays.set(gsk, daySet);
  }

  // 1. Faculty workload balance
  const facultyWorkloadStats = domain.faculty
    .filter((f) => f.isActive)
    .map((f) => {
      const assigned = facultyPeriodMap.get(f.id) ?? 0;
      const pct = f.maxWeeklyPeriods > 0 ? Math.round((assigned / f.maxWeeklyPeriods) * 100) : 0;
      return {
        facultyId: f.id,
        name: f.name,
        assignedPeriods: assigned,
        maxPeriods: f.maxWeeklyPeriods,
        utilizationPct: pct,
      };
    });

  const utilizations = facultyWorkloadStats.map((w) => w.utilizationPct);
  const meanUtil =
    utilizations.length > 0
      ? utilizations.reduce((a, b) => a + b, 0) / utilizations.length
      : 0;
  const variance =
    utilizations.length > 0
      ? utilizations.reduce((acc, u) => acc + Math.pow(u - meanUtil, 2), 0) / utilizations.length
      : 0;
  const stdDev = Math.sqrt(variance);
  const workloadBalanceScore = Math.max(0, Math.min(100, Math.round(100 - stdDev * 1.4)));

  // 2. Student compactness (fewer idle gaps excluding lunch break)
  const teachingPeriods = domain.timeSlots
    .filter((t) => !t.isBreak)
    .map((t) => t.periodNumber)
    .sort((a, b) => a - b);
  const periodRank = new Map(teachingPeriods.map((p, i) => [p, i]));

  let studentGaps = 0;
  for (const periods of groupScheduleByDay.values()) {
    const ranks = periods
      .map((p) => periodRank.get(p))
      .filter((r): r is number => r !== undefined)
      .sort((a, b) => a - b);
    if (ranks.length >= 2) {
      const span = ranks[ranks.length - 1] - ranks[0] + 1;
      studentGaps += Math.max(0, span - ranks.length);
    }
  }
  const studentCompactnessScore = Math.max(0, Math.min(100, Math.round(100 - studentGaps * 4)));

  // 3. Faculty compactness & consecutive overload (> 2 consecutive periods)
  let facultyGaps = 0;
  let consecutiveOverload = 0;
  for (const periods of facultyScheduleByDay.values()) {
    const ranks = Array.from(
      new Set(
        periods
          .map((p) => periodRank.get(p))
          .filter((r): r is number => r !== undefined)
      )
    ).sort((a, b) => a - b);
    if (ranks.length >= 2) {
      const span = ranks[ranks.length - 1] - ranks[0] + 1;
      facultyGaps += Math.max(0, span - ranks.length);
    }
    let streak = 1;
    for (let i = 1; i < ranks.length; i++) {
      if (ranks[i] === ranks[i - 1] + 1) {
        streak += 1;
        if (streak > 2) consecutiveOverload += 1;
      } else {
        streak = 1;
      }
    }
  }
  const facultyCompactnessScore = Math.max(0, Math.min(100, Math.round(100 - facultyGaps * 3)));
  const consecutiveReliefScore = Math.max(
    0,
    Math.min(100, Math.round(100 - consecutiveOverload * 8))
  );

  // 4. Subject spread across week
  let spreadRatioSum = 0;
  let spreadCount = 0;
  for (const ca of domain.courseAssignments) {
    const expectedDays = Math.min(domain.workingDays.length, ca.sessionPattern.length);
    if (expectedDays > 0) {
      const actualDays = groupSubjectDays.get(`${ca.studentGroupId}:${ca.subjectId}`)?.size ?? 0;
      spreadRatioSum += Math.min(1, actualDays / expectedDays);
      spreadCount += 1;
    }
  }
  const subjectDistributionScore =
    spreadCount > 0 ? Math.round((spreadRatioSum / spreadCount) * 100) : 100;

  // 5. Room utilization
  const activeRooms = domain.rooms.filter((r) => r.isAvailable).length;
  const maxRoomCapacityPeriods = activeRooms * domain.workingDays.length * teachingPeriods.length;
  const utilizationRatio =
    maxRoomCapacityPeriods > 0 ? totalScheduledPeriods / maxRoomCapacityPeriods : 0;
  const roomUtilizationScore = Math.min(100, Math.round(55 + utilizationRatio * 90));

  // 6. Faculty preferences
  const preferenceMatchScore =
    totalScheduledPeriods > 0
      ? Math.min(100, Math.round(65 + (preferredSlotMatches / totalScheduledPeriods) * 35))
      : 100;

  const totalScore = Math.round(
    workloadBalanceScore * 0.22 +
      studentCompactnessScore * 0.22 +
      facultyCompactnessScore * 0.14 +
      subjectDistributionScore * 0.16 +
      consecutiveReliefScore * 0.1 +
      roomUtilizationScore * 0.08 +
      preferenceMatchScore * 0.08
  );

  return {
    totalScore,
    workloadBalanceScore,
    studentCompactnessScore,
    facultyCompactnessScore,
    subjectDistributionScore,
    consecutiveReliefScore,
    roomUtilizationScore,
    preferenceMatchScore,
    facultyWorkloadStats,
  };
}
