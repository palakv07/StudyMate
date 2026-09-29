export interface StudyStats {
  solved: number;
  total: number;
  streak: number;
  weakTopics: string[];
  strongTopics: string[];
  todaySolved: number;
  focusMinutes: number;
  averageSolveTime: number;
}

export interface StudyTask {
  id: string;
  text: string;
  topic?: string;
  dueDate?: string;
  completed: boolean;
  createdAt: string;
}

export interface FocusSessionState {
  isActive: boolean;
  isPaused: boolean;
  topic: string;
  durationMinutes: number;
  remainingSeconds: number;
  totalSeconds: number;
}

export const DEFAULT_STUDY_DATA: StudyStats = {
  solved: 40,
  total: 44,
  streak: 5,
  weakTopics: ["Dynamic Programming", "Bit Manipulation", "Graph"],
  strongTopics: ["Arrays", "Two Pointers", "Binary Search", "Stack"],
  todaySolved: 3,
  focusMinutes: 85,
  averageSolveTime: 24.5,
};

export const DEFAULT_RECOMMENDED_PROBLEMS = [
  {
    problem: "Coin Change",
    topic: "Dynamic Programming",
    difficulty: "Medium",
    weaknessScore: 48,
    estimatedMinutes: 45,
    reason: "High weakness score in Dynamic Programming. Core coin change unbounded knapsack pattern.",
  },
  {
    problem: "Longest Increasing Subsequence",
    topic: "Dynamic Programming",
    difficulty: "Medium",
    weaknessScore: 45,
    estimatedMinutes: 40,
    reason: "Crucial DP subsequence pattern for technical interviews.",
  },
  {
    problem: "Number of 1 Bits",
    topic: "Bit Manipulation",
    difficulty: "Easy",
    weaknessScore: 40,
    estimatedMinutes: 20,
    reason: "Quick win to build confidence in Bit Manipulation operations.",
  },
  {
    problem: "Course Schedule",
    topic: "Graph",
    difficulty: "Medium",
    weaknessScore: 38,
    estimatedMinutes: 45,
    reason: "Topological sort pattern needed to solidify graph dependency logic.",
  },
];

const TASKS_STORAGE_KEY = "studymate_voice_tasks";

export function getLocalTasks(): StudyTask[] {
  try {
    const data = localStorage.getItem(TASKS_STORAGE_KEY);
    if (data) {
      return JSON.parse(data);
    }
  } catch (e) {
    console.error("Failed to load tasks from localStorage", e);
  }
  return [
    {
      id: "task-1",
      text: "Solve 2 Medium Dynamic Programming problems",
      topic: "Dynamic Programming",
      dueDate: "Today",
      completed: false,
      createdAt: new Date().toISOString(),
    },
    {
      id: "task-2",
      text: "Review Two Pointers flashcards and sliding window template",
      topic: "Two Pointers",
      dueDate: "Tomorrow",
      completed: true,
      createdAt: new Date().toISOString(),
    },
  ];
}

export function saveLocalTasks(tasks: StudyTask[]): void {
  try {
    localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(tasks));
  } catch (e) {
    console.error("Failed to save tasks to localStorage", e);
  }
}

export function addLocalTask(text: string, topic?: string, dueDate?: string): StudyTask {
  const tasks = getLocalTasks();
  const newTask: StudyTask = {
    id: `task-${Date.now()}`,
    text,
    topic: topic || "General Study",
    dueDate: dueDate || "Upcoming",
    completed: false,
    createdAt: new Date().toISOString(),
  };
  const updated = [newTask, ...tasks];
  saveLocalTasks(updated);
  return newTask;
}

export function toggleLocalTask(id: string): StudyTask[] {
  const tasks = getLocalTasks();
  const updated = tasks.map((t) =>
    t.id === id ? { ...t, completed: !t.completed } : t
  );
  saveLocalTasks(updated);
  return updated;
}

export function deleteLocalTask(id: string): StudyTask[] {
  const tasks = getLocalTasks();
  const updated = tasks.filter((t) => t.id !== id);
  saveLocalTasks(updated);
  return updated;
}
