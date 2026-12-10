import {
  SchedulingDomain,
  SessionPlacement,
  SolverConstraintsInput,
  ValidationConflict,
  ValidationReport,
} from './domain.ts';

function getCoveredPeriods(startPeriod: number, duration: number): number[] {
  const periods: number[] = [];
  for (let i = 0; i < duration; i++) {
    periods.push(startPeriod + i);
  }
  return periods;
}

export function validateTimetable(
  domain: SchedulingDomain,
  sessions: SessionPlacement[],
  options?: {
    lockedBaseline?: SessionPlacement[];
    constraints?: SolverConstraintsInput;
    ignoreMissingRequirements?: boolean;
  }
): ValidationReport {
  const conflicts: ValidationConflict[] = [];
  const groupMap = new Map(domain.studentGroups.map((g) => [g.id, g]));
  const subjectMap = new Map(domain.subjects.map((s) => [s.id, s]));
  const facultyMap = new Map(domain.faculty.map((f) => [f.id, f]));
  const roomMap = new Map(domain.rooms.map((r) => [r.id, r]));
  const slotMap = new Map(domain.timeSlots.map((t) => [t.periodNumber, t]));
  const assignmentMap = new Map(domain.courseAssignments.map((a) => [a.id, a]));

  const facultyOccupancy = new Map<string, SessionPlacement[]>();
  const groupOccupancy = new Map<string, SessionPlacement[]>();
  const roomOccupancy = new Map<string, SessionPlacement[]>();
  const facultyPeriodsCount = new Map<string, number>();

  const constraints = options?.constraints;

  sessions.forEach((session, idx) => {
    const sid = session.id ?? `session-${idx}`;
    const group = groupMap.get(session.studentGroupId);
    const subject = subjectMap.get(session.subjectId);
    const fac = facultyMap.get(session.facultyId);
    const room = roomMap.get(session.roomId);
    const covered = getCoveredPeriods(session.startPeriod, session.duration);

    facultyPeriodsCount.set(
      session.facultyId,
      (facultyPeriodsCount.get(session.facultyId) ?? 0) + session.duration
    );

    // Check breaks and valid period bounds
    for (const p of covered) {
      const slot = slotMap.get(p);
      if (!slot || slot.isBreak) {
        conflicts.push({
          id: `break-${sid}-${p}`,
          severity: 'HARD',
          type: 'CROSSES_BREAK',
          message: `${subject?.code ?? 'Session'} for ${group?.name ?? 'Group'} overlaps break/invalid period P${p}.`,
          dayOfWeek: session.dayOfWeek,
          periodNumber: p,
          sessionIds: [sid],
          affectedEntities: {
            studentGroupId: session.studentGroupId,
            subjectId: session.subjectId,
            facultyId: session.facultyId,
            roomId: session.roomId,
          },
          suggestion: 'Move session to consecutive non-break teaching periods.',
        });
      }
    }

    // Check Saturday afternoon or blocked slots
    if (constraints?.keepSaturdayAfternoonFree && session.dayOfWeek === 6) {
      for (const p of covered) {
        const slot = slotMap.get(p);
        if (slot?.isAfternoon) {
          conflicts.push({
            id: `blocked-sat-${sid}-${p}`,
            severity: 'HARD',
            type: 'BLOCKED_SLOT_VIOLATION',
            message: `${subject?.code ?? 'Session'} scheduled during blocked Saturday afternoon (P${p}).`,
            dayOfWeek: session.dayOfWeek,
            periodNumber: p,
            sessionIds: [sid],
            affectedEntities: {
              studentGroupId: session.studentGroupId,
              facultyId: session.facultyId,
              roomId: session.roomId,
            },
            suggestion: 'Reassign to morning periods or Monday–Friday slots.',
          });
        }
      }
    }

    if (constraints?.blockedSlots) {
      for (const blk of constraints.blockedSlots) {
        if (blk.dayOfWeek === session.dayOfWeek) {
          for (const p of covered) {
            if (blk.periods.includes(p)) {
              conflicts.push({
                id: `blocked-${sid}-${p}`,
                severity: 'HARD',
                type: 'BLOCKED_SLOT_VIOLATION',
                message: `Session violates blocked slot on day ${session.dayOfWeek} period ${p}.`,
                dayOfWeek: session.dayOfWeek,
                periodNumber: p,
                sessionIds: [sid],
                affectedEntities: { studentGroupId: session.studentGroupId },
                suggestion: 'Move session outside blocked institutional periods.',
              });
            }
          }
        }
      }
    }

    // Check faculty availability
    if (fac) {
      for (const p of covered) {
        const status = fac.availability[`${session.dayOfWeek}:${p}`] ?? 'AVAILABLE';
        const extraUnavail = constraints?.unavailableFaculty?.some(
          (u) =>
            u.facultyId === fac.id &&
            (!u.days || u.days.length === 0 || u.days.includes(session.dayOfWeek)) &&
            (!u.periods || u.periods.length === 0 || u.periods.includes(p))
        );
        if (status === 'UNAVAILABLE' || extraUnavail) {
          conflicts.push({
            id: `fac-unavail-${sid}-${p}`,
            severity: 'HARD',
            type: 'FACULTY_UNAVAILABLE',
            message: `${fac.name} is unavailable on Day ${session.dayOfWeek} Period ${p} (${subject?.code ?? ''}).`,
            dayOfWeek: session.dayOfWeek,
            periodNumber: p,
            sessionIds: [sid],
            affectedEntities: {
              facultyId: fac.id,
              studentGroupId: session.studentGroupId,
              subjectId: session.subjectId,
            },
            suggestion: `Reassign to another qualified faculty or move to an available slot for ${fac.name}.`,
          });
        }
      }
    }

    // Check room capacity & room type & equipment
    if (room && group) {
      if (room.capacity < group.studentCount) {
        conflicts.push({
          id: `room-cap-${sid}`,
          severity: 'HARD',
          type: 'ROOM_CAPACITY_EXCEEDED',
          message: `Room ${room.code} (cap ${room.capacity}) cannot fit ${group.name} (${group.studentCount} students).`,
          dayOfWeek: session.dayOfWeek,
          periodNumber: session.startPeriod,
          sessionIds: [sid],
          affectedEntities: { roomId: room.id, studentGroupId: group.id },
          suggestion: `Assign a room with capacity >= ${group.studentCount}.`,
        });
      }
    }

    if (room && subject) {
      const ca = session.courseAssignmentId ? assignmentMap.get(session.courseAssignmentId) : undefined;
      const reqRoomType = ca?.preferredRoomType ?? subject.preferredRoomType;
      const reqEquip = ca?.requiredEquipment ?? subject.requiredEquipment ?? [];

      if (session.sessionType === 'PRACTICAL') {
        const isLab = room.roomType === 'COMPUTER_LAB' || room.roomType === 'SPECIALIZED_LAB';
        if (!isLab || (reqRoomType !== 'CLASSROOM' && room.roomType !== reqRoomType)) {
          conflicts.push({
            id: `room-type-${sid}`,
            severity: 'HARD',
            type: 'ROOM_TYPE_MISMATCH',
            message: `Practical ${subject.code} requires ${reqRoomType}, but ${room.code} is ${room.roomType}.`,
            dayOfWeek: session.dayOfWeek,
            periodNumber: session.startPeriod,
            sessionIds: [sid],
            affectedEntities: { roomId: room.id, subjectId: subject.id },
            suggestion: `Allocate a suitable ${reqRoomType} laboratory.`,
          });
        }
        if (session.duration < 2) {
          conflicts.push({
            id: `lab-dur-${sid}`,
            severity: 'HARD',
            type: 'LAB_NON_CONSECUTIVE',
            message: `Practical session ${subject.code} for ${group?.name ?? ''} is duration ${session.duration}; must be consecutive multi-period block.`,
            dayOfWeek: session.dayOfWeek,
            periodNumber: session.startPeriod,
            sessionIds: [sid],
            affectedEntities: { subjectId: subject.id, studentGroupId: session.studentGroupId },
            suggestion: 'Combine into consecutive 2-period laboratory blocks.',
          });
        }
      }

      if (reqEquip.length > 0) {
        const missing = reqEquip.filter((eq) => !room.equipment.includes(eq));
        if (missing.length > 0) {
          conflicts.push({
            id: `equip-${sid}`,
            severity: 'HARD',
            type: 'EQUIPMENT_MISSING',
            message: `Room ${room.code} lacks required equipment [${missing.join(', ')}] for ${subject.code}.`,
            dayOfWeek: session.dayOfWeek,
            periodNumber: session.startPeriod,
            sessionIds: [sid],
            affectedEntities: { roomId: room.id, subjectId: subject.id },
            suggestion: `Select a room equipped with ${missing.join(', ')}.`,
          });
        }
      }
    }

    // Track occupancy
    for (const p of covered) {
      const fKey = `${session.facultyId}:${session.dayOfWeek}:${p}`;
      const gKey = `${session.studentGroupId}:${session.dayOfWeek}:${p}`;
      const rKey = `${session.roomId}:${session.dayOfWeek}:${p}`;

      facultyOccupancy.set(fKey, [...(facultyOccupancy.get(fKey) ?? []), session]);
      groupOccupancy.set(gKey, [...(groupOccupancy.get(gKey) ?? []), session]);
      roomOccupancy.set(rKey, [...(roomOccupancy.get(rKey) ?? []), session]);
    }
  });

  // Double-booking checks
  for (const [key, list] of facultyOccupancy.entries()) {
    if (list.length > 1) {
      const [facultyId, dayStr, periodStr] = key.split(':');
      const fac = facultyMap.get(facultyId);
      conflicts.push({
        id: `fac-double-${key}`,
        severity: 'HARD',
        type: 'FACULTY_DOUBLE_BOOKING',
        message: `${fac?.name ?? facultyId} is double-booked on Day ${dayStr} Period ${periodStr} across ${list.length} groups.`,
        dayOfWeek: Number(dayStr),
        periodNumber: Number(periodStr),
        sessionIds: list.map((s, i) => s.id ?? `idx-${i}`),
        affectedEntities: { facultyId },
        suggestion: 'Move one overlapping session to a free slot or assign an alternate qualified faculty.',
      });
    }
  }

  for (const [key, list] of groupOccupancy.entries()) {
    if (list.length > 1) {
      const [groupId, dayStr, periodStr] = key.split(':');
      const grp = groupMap.get(groupId);
      conflicts.push({
        id: `grp-double-${key}`,
        severity: 'HARD',
        type: 'GROUP_DOUBLE_BOOKING',
        message: `Student group ${grp?.name ?? groupId} has ${list.length} simultaneous sessions on Day ${dayStr} Period ${periodStr}.`,
        dayOfWeek: Number(dayStr),
        periodNumber: Number(periodStr),
        sessionIds: list.map((s, i) => s.id ?? `idx-${i}`),
        affectedEntities: { studentGroupId: groupId },
        suggestion: 'Reschedule one of the conflicting classes to an open period for this section.',
      });
    }
  }

  for (const [key, list] of roomOccupancy.entries()) {
    if (list.length > 1) {
      const [roomId, dayStr, periodStr] = key.split(':');
      const rm = roomMap.get(roomId);
      conflicts.push({
        id: `room-double-${key}`,
        severity: 'HARD',
        type: 'ROOM_DOUBLE_BOOKING',
        message: `Room ${rm?.code ?? roomId} is double-booked on Day ${dayStr} Period ${periodStr}.`,
        dayOfWeek: Number(dayStr),
        periodNumber: Number(periodStr),
        sessionIds: list.map((s, i) => s.id ?? `idx-${i}`),
        affectedEntities: { roomId },
        suggestion: 'Reassign one session to an available room of matching type and capacity.',
      });
    }
  }

  // Max faculty workload check
  for (const [facultyId, total] of facultyPeriodsCount.entries()) {
    const fac = facultyMap.get(facultyId);
    if (fac && total > fac.maxWeeklyPeriods) {
      conflicts.push({
        id: `fac-overload-${facultyId}`,
        severity: 'HARD',
        type: 'FACULTY_OVERLOAD',
        message: `${fac.name} assigned ${total} weekly periods, exceeding max cap of ${fac.maxWeeklyPeriods}.`,
        sessionIds: sessions.filter((s) => s.facultyId === facultyId).map((s, i) => s.id ?? `${i}`),
        affectedEntities: { facultyId },
        suggestion: 'Redistribute at least ' + (total - fac.maxWeeklyPeriods) + ' period(s) to other qualified faculty.',
      });
    }
  }

  // Course assignment weekly period satisfaction
  if (!options?.ignoreMissingRequirements) {
    for (const ca of domain.courseAssignments) {
      if (constraints?.scope === 'GROUP' && constraints.targetGroupId && ca.studentGroupId !== constraints.targetGroupId) {
        continue;
      }
      if (constraints?.scope === 'DEPARTMENT' && constraints.targetDepartmentId) {
        const grp = groupMap.get(ca.studentGroupId);
        if (grp && grp.departmentId !== constraints.targetDepartmentId) continue;
      }
      const matching = sessions.filter(
        (s) =>
          (s.courseAssignmentId && s.courseAssignmentId === ca.id) ||
          (s.studentGroupId === ca.studentGroupId && s.subjectId === ca.subjectId)
      );
      const scheduledSum = matching.reduce((acc, s) => acc + s.duration, 0);
      const grp = groupMap.get(ca.studentGroupId);
      const sub = subjectMap.get(ca.subjectId);
      if (scheduledSum < ca.periodsPerWeek) {
        conflicts.push({
          id: `req-missing-${ca.id}`,
          severity: 'HARD',
          type: 'MISSING_REQUIRED_PERIODS',
          message: `${grp?.name ?? ''} · ${sub?.code ?? ''} has ${scheduledSum}/${ca.periodsPerWeek} required weekly periods.`,
          sessionIds: matching.map((s, i) => s.id ?? `${i}`),
          affectedEntities: {
            studentGroupId: ca.studentGroupId,
            subjectId: ca.subjectId,
            facultyId: ca.facultyId,
          },
          suggestion: 'Schedule remaining periods or run Auto-Repair / Solver to complete allocation.',
        });
      } else if (scheduledSum > ca.periodsPerWeek) {
        conflicts.push({
          id: `req-over-${ca.id}`,
          severity: 'HARD',
          type: 'OVER_ALLOCATED_PERIODS',
          message: `${grp?.name ?? ''} · ${sub?.code ?? ''} has ${scheduledSum} scheduled periods, exceeding requirement of ${ca.periodsPerWeek}.`,
          sessionIds: matching.map((s, i) => s.id ?? `${i}`),
          affectedEntities: {
            studentGroupId: ca.studentGroupId,
            subjectId: ca.subjectId,
          },
          suggestion: 'Remove excess sessions to match curriculum weekly hours.',
        });
      }
    }
  }

  // Locked session preservation
  if (options?.lockedBaseline && options.lockedBaseline.length > 0) {
    for (const locked of options.lockedBaseline) {
      if (!locked.isLocked) continue;
      const preserved = sessions.some(
        (s) =>
          s.studentGroupId === locked.studentGroupId &&
          s.subjectId === locked.subjectId &&
          s.facultyId === locked.facultyId &&
          s.roomId === locked.roomId &&
          s.dayOfWeek === locked.dayOfWeek &&
          s.startPeriod === locked.startPeriod &&
          s.duration === locked.duration
      );
      if (!preserved) {
        conflicts.push({
          id: `locked-${locked.id ?? `${locked.studentGroupId}-${locked.dayOfWeek}-${locked.startPeriod}`}`,
          severity: 'HARD',
          type: 'LOCKED_SESSION_MODIFIED',
          message: `Locked session (${subjectMap.get(locked.subjectId)?.code ?? ''} for ${groupMap.get(locked.studentGroupId)?.name ?? ''}) on Day ${locked.dayOfWeek} P${locked.startPeriod} was altered or removed.`,
          dayOfWeek: locked.dayOfWeek,
          periodNumber: locked.startPeriod,
          sessionIds: locked.id ? [locked.id] : [],
          affectedEntities: {
            studentGroupId: locked.studentGroupId,
            subjectId: locked.subjectId,
            facultyId: locked.facultyId,
            roomId: locked.roomId,
          },
          suggestion: 'Restore locked session to its protected slot.',
        });
      }
    }
  }

  const hardConflictCount = conflicts.filter((c) => c.severity === 'HARD').length;
  const softWarningCount = conflicts.filter((c) => c.severity === 'SOFT').length;

  return {
    isValid: hardConflictCount === 0,
    hardConflictCount,
    softWarningCount,
    conflicts,
    checkedSessionCount: sessions.length,
  };
}
