export type IntentType =
  | "STUDY_PLAN"
  | "PROGRESS"
  | "RECOMMENDATION"
  | "START_SESSION"
  | "PAUSE_SESSION"
  | "RESUME_SESSION"
  | "FINISH_SESSION"
  | "ADD_TASK"
  | "HELP"
  | "UNKNOWN";

export interface RecognizedIntent {
  intent: IntentType;
  confidence: number;
  rawQuery: string;
  entities: {
    topic?: string;
    durationMinutes?: number;
    taskText?: string;
    dueDate?: string;
  };
}

const escapeRegExp = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Word-boundary match that also works for terms like "C++" (where \b would not). */
function hasTerm(text: string, term: string): boolean {
  return new RegExp(`(^|[^a-z0-9])${escapeRegExp(term.toLowerCase())}($|[^a-z0-9+])`, "i").test(text);
}

const TOPIC_ALIASES: Array<[string, string]> = [
  ["dynamic programming", "Dynamic Programming"],
  ["dp", "Dynamic Programming"],
  ["binary search", "Binary Search"],
  ["two pointers", "Two Pointers"],
  ["sliding window", "Sliding Window"],
  ["graph", "Graph"],
  ["graphs", "Graph"],
  ["tree", "Trees"],
  ["trees", "Trees"],
  ["array", "Arrays"],
  ["arrays", "Arrays"],
  ["bit manipulation", "Bit Manipulation"],
  ["stack", "Stack"],
  ["queue", "Queue"],
  ["heap", "Heap"],
  ["java", "Java"],
  ["python", "Python"],
  ["c++", "C++"],
  ["sql", "SQL"],
  ["system design", "System Design"],
];

function detectTopic(text: string): string | undefined {
  const lower = text.toLowerCase();
  for (const [alias, canonical] of TOPIC_ALIASES) {
    if (hasTerm(lower, alias)) return canonical;
  }
  return undefined;
}

export function recognizeIntent(query: string): RecognizedIntent {
  const trimmed = query.trim();
  const lower = trimmed.toLowerCase();

  // Helper patterns
  // 1. ADD_TASK
  if (
    lower.startsWith("add ") ||
    lower.startsWith("remind me to ") ||
    lower.startsWith("create task ") ||
    lower.startsWith("add task ") ||
    lower.includes("add to my study plan") ||
    lower.includes("remind me")
  ) {
    let taskText = trimmed;
    let dueDate = "Upcoming";

    // Extract task text and relative dates
    if (lower.startsWith("remind me to ")) {
      taskText = trimmed.slice(13).trim();
    } else if (lower.startsWith("add task ")) {
      taskText = trimmed.slice(9).trim();
    } else if (lower.startsWith("add ")) {
      taskText = trimmed.slice(4).trim();
    } else if (lower.startsWith("create task ")) {
      taskText = trimmed.slice(12).trim();
    }

    if (lower.includes("tomorrow")) {
      dueDate = "Tomorrow";
      taskText = taskText.replace(/tomorrow/i, "").trim();
    } else if (lower.includes("today") || lower.includes("tonight")) {
      dueDate = "Today";
      taskText = taskText.replace(/today|tonight/i, "").trim();
    } else if (lower.includes("next week")) {
      dueDate = "Next week";
      taskText = taskText.replace(/next week/i, "").trim();
    }

    const matchedTopic = detectTopic(trimmed);

    return {
      intent: "ADD_TASK",
      confidence: 0.95,
      rawQuery: trimmed,
      entities: {
        taskText: taskText || trimmed,
        dueDate,
        topic: matchedTopic,
      },
    };
  }

  // 2. FOCUS SESSION CONTROLS
  if (
    lower.includes("pause my session") ||
    lower.includes("pause session") ||
    lower.includes("pause timer") ||
    lower === "pause" ||
    lower === "hold on"
  ) {
    return { intent: "PAUSE_SESSION", confidence: 0.98, rawQuery: trimmed, entities: {} };
  }

  if (
    lower.includes("resume my session") ||
    lower.includes("resume session") ||
    lower.includes("resume timer") ||
    lower.includes("unpause") ||
    lower === "resume" ||
    lower === "continue session" ||
    lower === "continue"
  ) {
    return { intent: "RESUME_SESSION", confidence: 0.98, rawQuery: trimmed, entities: {} };
  }

  if (
    lower.includes("finish my session") ||
    lower.includes("finish session") ||
    lower.includes("end session") ||
    lower.includes("stop session") ||
    lower.includes("stop timer") ||
    lower.includes("complete session") ||
    lower.includes("done studying") ||
    lower === "finish" ||
    lower === "stop"
  ) {
    return { intent: "FINISH_SESSION", confidence: 0.98, rawQuery: trimmed, entities: {} };
  }

  if (
    lower.includes("start") &&
    (lower.includes("session") ||
      lower.includes("study") ||
      lower.includes("focus") ||
      lower.includes("timer") ||
      /\d+\s*(?:min|minute)/.test(lower))
  ) {
    let duration = 45;
    const minMatch = lower.match(/(\d+)\s*(?:min|minute)/);
    if (minMatch) {
      duration = parseInt(minMatch[1], 10);
    }

    const topic = detectTopic(trimmed);

    return {
      intent: "START_SESSION",
      confidence: 0.95,
      rawQuery: trimmed,
      entities: {
        durationMinutes: duration,
        topic,
      },
    };
  }

  // 3. STUDY PLAN
  if (
    lower.includes("study plan") ||
    lower.includes("what should i study") ||
    lower.includes("what do i study") ||
    lower.includes("what should i learn") ||
    lower.includes("plan for today") ||
    lower.includes("today's plan") ||
    lower.includes("schedule for today") ||
    lower.includes("study today") ||
    lower === "study plan"
  ) {
    return { intent: "STUDY_PLAN", confidence: 0.95, rawQuery: trimmed, entities: {} };
  }

  // 4. PROGRESS & STATS
  if (
    lower.includes("how am i doing") ||
    lower.includes("my progress") ||
    lower.includes("show my progress") ||
    lower.includes("what did i accomplish") ||
    lower.includes("what have i completed") ||
    lower.includes("my stats") ||
    lower.includes("how many problems") ||
    lower.includes("streak") ||
    lower.includes("progress report") ||
    lower === "progress"
  ) {
    return { intent: "PROGRESS", confidence: 0.95, rawQuery: trimmed, entities: {} };
  }

  // 5. RECOMMENDATION & WEAK TOPICS
  if (
    lower.includes("what should i practice") ||
    lower.includes("what should i solve") ||
    lower.includes("weakest topic") ||
    lower.includes("weak topics") ||
    lower.includes("what is my weak") ||
    lower.includes("solve next") ||
    lower.includes("recommend") ||
    lower.includes("practice next") ||
    lower.includes("what to solve") ||
    lower.includes("next question")
  ) {
    return { intent: "RECOMMENDATION", confidence: 0.95, rawQuery: trimmed, entities: {} };
  }

  // 6. HELP
  if (
    lower === "help" ||
    lower.includes("what can you do") ||
    lower.includes("how does this work") ||
    lower.includes("commands") ||
    lower.includes("who are you")
  ) {
    return { intent: "HELP", confidence: 0.9, rawQuery: trimmed, entities: {} };
  }

  return { intent: "UNKNOWN", confidence: 0.3, rawQuery: trimmed, entities: {} };
}
