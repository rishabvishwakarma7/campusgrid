import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import {
  SchedulingDomain,
  SolverConstraintsInput,
  ValidationReport,
} from '../optimizer/domain.ts';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export const AiStructuredScheduleSchema = z.object({
  action: z.enum([
    'GENERATE_TIMETABLE',
    'REPAIR_TIMETABLE',
    'EXPLAIN_CONFLICT',
    'CLARIFICATION_NEEDED',
  ]),
  scope: z.enum(['ENTIRE_COLLEGE', 'DEPARTMENT', 'GROUP']).default('ENTIRE_COLLEGE'),
  targetDepartmentId: z.string().nullable().optional(),
  targetGroupId: z.string().nullable().optional(),
  month: z.number().int().min(1).max(12).default(1),
  year: z.number().int().min(2025).max(2035).default(2027),
  unavailableFaculty: z
    .array(
      z.object({
        facultyId: z.string(),
        days: z.array(z.number().int().min(1).max(6)).optional(),
        periods: z.array(z.number().int().min(1).max(8)).optional(),
      })
    )
    .default([]),
  keepSaturdayAfternoonFree: z.boolean().default(false),
  labBlockDuration: z.number().int().min(2).max(4).default(2),
  preserveLockedSessions: z.boolean().default(true),
  balanceFacultyWorkload: z.boolean().default(true),
  avoidConsecutiveFacultyClasses: z.boolean().default(false),
  minimizeStudentGaps: z.boolean().default(true),
  minimizeFacultyGaps: z.boolean().default(true),
  clarificationQuestion: z.string().nullable().optional(),
  reasoningSummary: z.string(),
});

export type AiStructuredScheduleRequest = z.infer<typeof AiStructuredScheduleSchema>;

export interface CopilotContextCatalog {
  departments: Array<{ id: string; code: string; name: string }>;
  studentGroups: Array<{ id: string; name: string; departmentId: string; semester: number; section: string }>;
  faculty: Array<{ id: string; employeeCode: string; name: string; departmentId: string; maxWeeklyPeriods: number }>;
  subjects: Array<{ id: string; code: string; name: string; sessionType: string }>;
  rooms: Array<{ id: string; code: string; name: string; roomType: string; capacity: number }>;
  currentConflicts: Array<{ type: string; message: string; severity: string }>;
}

export async function interpretSchedulePrompt(
  prompt: string,
  catalog: CopilotContextCatalog,
  history: Array<{ role: 'user' | 'assistant'; text: string }> = []
): Promise<AiStructuredScheduleRequest> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured in server environment.');
  }

  const systemInstruction = `You are CAMPUSGRID AI — Smart Schedule Copilot, an expert academic timetable planner.
Your sole job is to translate a college administrator's natural-language request into a strict structured JSON scheduling request referencing ACTUAL UUIDs from the provided college catalog.

CRITICAL RULES:
1. Never invent timetable session placements, room assignments, or fake IDs. You only produce structured constraint parameters for the mathematical solver or request clarification.
2. Map entity names (departments, student groups/sections, faculty names like "Professor Sharma") to their exact UUIDs in the catalog.
3. Day indices: 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday, 6=Saturday.
4. Period indices: 1,2,3,4 are morning, 5 is Lunch Break, 6,7,8 are afternoon.
5. If the user asks why there is a conflict or asks to inspect conflicts, set action = "EXPLAIN_CONFLICT".
6. If the user asks to fix/repair an unexpected absence or conflict with minimal disruption (e.g. "Prof. Sharma is unavailable on Thursday. Find the best replacement arrangement without disturbing other departments"), set action = "REPAIR_TIMETABLE" and populate unavailableFaculty with the exact facultyId and days.
7. If a request is critically ambiguous (e.g. refers to an unknown faculty/department or asks to generate for an unspecified semester/section when multiple match), set action = "CLARIFICATION_NEEDED" and provide a clear, concise administrative clarificationQuestion.
8. Always set preserveLockedSessions = true unless explicitly instructed otherwise.`;

  const contextBlock = JSON.stringify({
    catalog,
    recentConversation: history.slice(-6),
  });

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Academic Catalog & Context:\n${contextBlock}\n\nAdministrator Instruction:\n"${prompt}"`,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          action: {
            type: Type.STRING,
            description:
              'One of: GENERATE_TIMETABLE, REPAIR_TIMETABLE, EXPLAIN_CONFLICT, CLARIFICATION_NEEDED',
          },
          scope: {
            type: Type.STRING,
            description: 'One of: ENTIRE_COLLEGE, DEPARTMENT, GROUP',
          },
          targetDepartmentId: { type: Type.STRING, nullable: true },
          targetGroupId: { type: Type.STRING, nullable: true },
          month: { type: Type.INTEGER },
          year: { type: Type.INTEGER },
          unavailableFaculty: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                facultyId: { type: Type.STRING },
                days: { type: Type.ARRAY, items: { type: Type.INTEGER } },
                periods: { type: Type.ARRAY, items: { type: Type.INTEGER } },
              },
              required: ['facultyId'],
            },
          },
          keepSaturdayAfternoonFree: { type: Type.BOOLEAN },
          labBlockDuration: { type: Type.INTEGER },
          preserveLockedSessions: { type: Type.BOOLEAN },
          balanceFacultyWorkload: { type: Type.BOOLEAN },
          avoidConsecutiveFacultyClasses: { type: Type.BOOLEAN },
          minimizeStudentGaps: { type: Type.BOOLEAN },
          minimizeFacultyGaps: { type: Type.BOOLEAN },
          clarificationQuestion: { type: Type.STRING, nullable: true },
          reasoningSummary: { type: Type.STRING },
        },
        required: [
          'action',
          'scope',
          'month',
          'year',
          'unavailableFaculty',
          'keepSaturdayAfternoonFree',
          'labBlockDuration',
          'preserveLockedSessions',
          'balanceFacultyWorkload',
          'avoidConsecutiveFacultyClasses',
          'minimizeStudentGaps',
          'minimizeFacultyGaps',
          'reasoningSummary',
        ],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText);
  const validated = AiStructuredScheduleSchema.parse(parsed);

  // Sanitize UUID references against actual catalog
  const validDeptIds = new Set(catalog.departments.map((d) => d.id));
  const validGroupIds = new Set(catalog.studentGroups.map((g) => g.id));
  const validFacIds = new Set(catalog.faculty.map((f) => f.id));

  if (validated.targetDepartmentId && !validDeptIds.has(validated.targetDepartmentId)) {
    validated.targetDepartmentId = null;
  }
  if (validated.targetGroupId && !validGroupIds.has(validated.targetGroupId)) {
    validated.targetGroupId = null;
  }
  validated.unavailableFaculty = validated.unavailableFaculty.filter((u) =>
    validFacIds.has(u.facultyId)
  );

  return validated;
}

export async function generateCopilotExplanation(
  prompt: string,
  structured: AiStructuredScheduleRequest,
  validation: ValidationReport,
  qualityScore: number,
  domain: SchedulingDomain,
  extraNotes: string[] = []
): Promise<string> {
  if (!process.env.GEMINI_API_KEY) {
    return structured.reasoningSummary;
  }

  const factSheet = {
    adminPrompt: prompt,
    interpretedAction: structured.action,
    scope: structured.scope,
    qualityScore,
    isValid: validation.isValid,
    hardConflictCount: validation.hardConflictCount,
    topConflicts: validation.conflicts.slice(0, 6).map((c) => ({
      type: c.type,
      message: c.message,
      suggestion: c.suggestion,
    })),
    extraNotes,
    totalGroups: domain.studentGroups.length,
    totalFaculty: domain.faculty.length,
  };

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Summarize the optimization and validation outcome clearly for the college administrator in 2–4 concise, plain-English sentences. Reference only the exact facts below and highlight whether the schedule is ready for admin approval or needs conflict resolution.\n\nFacts:\n${JSON.stringify(
        factSheet
      )}`,
    });
    return (response.text ?? structured.reasoningSummary).trim();
  } catch {
    return structured.reasoningSummary;
  }
}

export function toSolverConstraints(
  req: AiStructuredScheduleRequest
): SolverConstraintsInput {
  return {
    scope: req.scope,
    targetDepartmentId: req.targetDepartmentId ?? null,
    targetGroupId: req.targetGroupId ?? null,
    unavailableFaculty: req.unavailableFaculty,
    keepSaturdayAfternoonFree: req.keepSaturdayAfternoonFree,
    labBlockDuration: req.labBlockDuration,
    preserveLockedSessions: req.preserveLockedSessions,
    balanceFacultyWorkload: req.balanceFacultyWorkload,
    avoidConsecutiveFacultyClasses: req.avoidConsecutiveFacultyClasses,
    minimizeStudentGaps: req.minimizeStudentGaps,
    minimizeFacultyGaps: req.minimizeFacultyGaps,
  };
}
