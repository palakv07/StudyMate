import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_RECOMMENDED_PROBLEMS,
  DEFAULT_STUDY_DATA,
  addLocalTask,
  deleteLocalTask,
  getLocalTasks,
  saveLocalTasks,
  toggleLocalTask,
  type FocusSessionState,
  type StudyStats,
  type StudyTask,
} from "../../data/studyData";
import { recognizeIntent } from "../../services/intentRouter";
import { voiceService } from "../../services/voiceService";
import {
  ProgressCard,
  RecommendationCard,
  StudyPlanCard,
  TaskListCard,
} from "./ActionCards";
import FocusTimer from "./FocusTimer";
import QuickCommands from "./QuickCommands";
import VoiceOrb, { type AssistantState } from "./VoiceOrb";

export interface ConversationMessage {
  id: string;
  sender: "user" | "assistant";
  text: string;
  timestamp: string;
  intent?: string;
  actionCard?: "STUDY_PLAN" | "PROGRESS" | "RECOMMENDATION" | "TASKS" | "NONE";
  cardData?: any;
}

interface VoiceAssistantProps {
  serverStats?: any;
  serverProblems?: any[];
  serverRecs?: any;
  onOpenDashboard?: () => void;
}

export default function VoiceAssistant({
  serverStats,
  serverProblems,
  serverRecs,
  onOpenDashboard,
}: VoiceAssistantProps) {
  const [assistantState, setAssistantState] = useState<AssistantState>("IDLE");
  const [transcript, setTranscript] = useState("");
  const [inputMessage, setInputMessage] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);

  // Focus Session State
  const [focusSession, setFocusSession] = useState<FocusSessionState>({
    isActive: false,
    isPaused: false,
    topic: "Dynamic Programming",
    durationMinutes: 45,
    remainingSeconds: 45 * 60,
    totalSeconds: 45 * 60,
  });

  // Local Study Tasks
  const [tasks, setTasks] = useState<StudyTask[]>([]);

  // Conversation history
  const [messages, setMessages] = useState<ConversationMessage[]>([
    {
      id: "welcome-1",
      sender: "assistant",
      text: "Hello! I'm StudyMate Voice, your conversational study assistant. How can I help with your LeetCode goals today? You can ask about your study plan, check your progress, or start a focus session.",
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      actionCard: "NONE",
    },
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTasks(getLocalTasks());
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, assistantState]);

  // Merge server stats with default data if needed
  const getAggregatedStats = useCallback((): StudyStats => {
    if (serverStats && (serverStats.solved_count !== undefined || serverStats.total_problems !== undefined)) {
      const weak = serverRecs?.weak_topics?.map((w: any) => w.topic) ||
        serverStats.weak_topics?.map((w: any) => w.topic) ||
        DEFAULT_STUDY_DATA.weakTopics;
      const topicDist = serverStats.topic_distribution || {};
      const strong = Object.keys(topicDist).length > 0
        ? Object.keys(topicDist).slice(0, 3)
        : DEFAULT_STUDY_DATA.strongTopics;

      return {
        solved: serverStats.solved_count ?? DEFAULT_STUDY_DATA.solved,
        total: serverStats.total_problems ?? DEFAULT_STUDY_DATA.total,
        streak: DEFAULT_STUDY_DATA.streak,
        weakTopics: weak.length ? weak : DEFAULT_STUDY_DATA.weakTopics,
        strongTopics: strong.length ? strong : DEFAULT_STUDY_DATA.strongTopics,
        todaySolved: 3,
        focusMinutes: DEFAULT_STUDY_DATA.focusMinutes,
        averageSolveTime: serverStats.average_solve_time ?? DEFAULT_STUDY_DATA.averageSolveTime,
      };
    }
    return DEFAULT_STUDY_DATA;
  }, [serverStats, serverRecs]);

  // Session Handlers
  const handleStartSession = useCallback((topic = "Dynamic Programming", minutes = 45) => {
    setFocusSession({
      isActive: true,
      isPaused: false,
      topic,
      durationMinutes: minutes,
      remainingSeconds: minutes * 60,
      totalSeconds: minutes * 60,
    });
  }, []);

  const handlePauseSession = useCallback(() => {
    setFocusSession((prev) => ({ ...prev, isPaused: true }));
  }, []);

  const handleResumeSession = useCallback(() => {
    setFocusSession((prev) => ({ ...prev, isPaused: false }));
  }, []);

  const handleFinishSession = useCallback((elapsedMinutes: number) => {
    setFocusSession((prev) => ({
      ...prev,
      isActive: false,
      isPaused: false,
    }));

    const completionMsg: ConversationMessage = {
      id: `msg-${Date.now()}`,
      sender: "assistant",
      text: `Focus session completed! Great work on ${elapsedMinutes} minute(s) of focused practice. I've logged this to your daily study progress.`,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      actionCard: "PROGRESS",
    };
    setMessages((prev) => [...prev, completionMsg]);
  }, []);

  // Task Handlers
  const handleToggleTask = (id: string) => {
    const updated = toggleLocalTask(id);
    setTasks(updated);
  };

  const handleDeleteTask = (id: string) => {
    const updated = deleteLocalTask(id);
    setTasks(updated);
  };

  // Main Command / Message Processor
  const processQuery = useCallback(
    (queryText: string) => {
      const trimmed = queryText.trim();
      if (!trimmed) return;

      setSpeechError(null);
      setTranscript("");

      // Add user message
      const userMsg: ConversationMessage = {
        id: `user-${Date.now()}`,
        sender: "user",
        text: trimmed,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };

      setMessages((prev) => [...prev, userMsg]);
      setAssistantState("THINKING");

      // Short delay for realistic assistant feel
      setTimeout(() => {
        const recognized = recognizeIntent(trimmed);
        const stats = getAggregatedStats();
        let replyText = "";
        let actionCard: ConversationMessage["actionCard"] = "NONE";
        let cardData: any = null;

        switch (recognized.intent) {
          case "STUDY_PLAN": {
            const primaryWeak = stats.weakTopics[0] || "Dynamic Programming";
            replyText = `Based on your recent practice data, you have been spending less time on ${primaryWeak}. I recommend a 45-minute ${primaryWeak} session today followed by 3 practice problems to reinforce key interview patterns.`;
            actionCard = "STUDY_PLAN";
            cardData = {
              topic: primaryWeak,
              durationMinutes: 45,
              problemsCount: 3,
            };
            break;
          }

          case "PROGRESS": {
            replyText = `Here is your current progress summary: You have solved ${stats.solved} out of ${stats.total} target problems, maintaining a ${stats.streak}-day streak! You completed ${stats.todaySolved} problems and logged ${stats.focusMinutes} minutes of focus time today.`;
            actionCard = "PROGRESS";
            break;
          }

          case "RECOMMENDATION": {
            const primaryWeak = stats.weakTopics[0] || "Dynamic Programming";
            const secWeak = stats.weakTopics[1] || "Bit Manipulation";
            replyText = `Your highest priority topic right now is ${primaryWeak}, followed by ${secWeak}. Here are top recommended problems tailored to improve your speed and accuracy.`;
            actionCard = "RECOMMENDATION";
            cardData = {
              problems:
                serverRecs?.recommendations && serverRecs.recommendations.length > 0
                  ? serverRecs.recommendations.map((r: any) => ({
                      problem: r.problem,
                      topic: r.topic,
                      difficulty: r.difficulty,
                      weaknessScore: r.weakness_score,
                    }))
                  : DEFAULT_RECOMMENDED_PROBLEMS,
            };
            break;
          }

          case "START_SESSION": {
            const dur = recognized.entities.durationMinutes || 45;
            const top = recognized.entities.topic || stats.weakTopics[0] || "Dynamic Programming";
            handleStartSession(top, dur);
            replyText = `Starting your ${dur}-minute focus session on ${top}. Timer is running. You can tell me to pause, resume, or finish anytime.`;
            break;
          }

          case "PAUSE_SESSION": {
            if (focusSession.isActive) {
              handlePauseSession();
              replyText = `I've paused your study session. Say "Resume my session" when you're ready to get back to it.`;
            } else {
              replyText = `You don't have an active study session right now. Say "Start my study session" to begin one.`;
            }
            break;
          }

          case "RESUME_SESSION": {
            if (focusSession.isActive) {
              handleResumeSession();
              replyText = `Resuming your focus timer. Keep up the momentum!`;
            } else {
              replyText = `There is no active session to resume. Would you like to start a new 45-minute focus block?`;
            }
            break;
          }

          case "FINISH_SESSION": {
            if (focusSession.isActive) {
              const elapsed = Math.max(
                1,
                Math.round(
                  (focusSession.totalSeconds - focusSession.remainingSeconds) / 60
                )
              );
              handleFinishSession(elapsed);
              replyText = `Session finished! Great job completing ${elapsed} minute(s) of study on ${focusSession.topic}.`;
            } else {
              replyText = `No study session is currently running.`;
            }
            break;
          }

          case "ADD_TASK": {
            const taskText = recognized.entities.taskText || "Study practice";
            const topic = recognized.entities.topic;
            const dueDate = recognized.entities.dueDate || "Upcoming";
            const newTask = addLocalTask(taskText, topic, dueDate);
            setTasks(getLocalTasks());
            replyText = `Done. I've added "${newTask.text}" to your study plan for ${dueDate}.`;
            actionCard = "TASKS";
            break;
          }

          case "HELP": {
            replyText = `I'm StudyMate Voice, your AI study assistant. Ask about your study plan, progress, recommendations, focus sessions, or tasks.`;
            break;
          }

          case "UNKNOWN":
          default: {
            replyText = `I'm not sure how to help with that yet. Try asking about your study plan, progress, recommendations, or starting a focus session.`;
            break;
          }
        }

        const assistantMsg: ConversationMessage = {
          id: `assistant-${Date.now()}`,
          sender: "assistant",
          text: replyText,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          intent: recognized.intent,
          actionCard,
          cardData,
        };

        setMessages((prev) => [...prev, assistantMsg]);
        setAssistantState("RESPONDING");

        // Speak response if unmuted
        voiceService.speak(replyText, () => {
          setAssistantState("IDLE");
        });
      }, 450);
    },
    [
      getAggregatedStats,
      focusSession,
      serverRecs,
      handleStartSession,
      handlePauseSession,
      handleResumeSession,
      handleFinishSession,
    ]
  );

  // Speech Recognition Toggle
  const toggleListening = () => {
    if (isListening) {
      voiceService.stopListening();
      setIsListening(false);
      setAssistantState("IDLE");
      return;
    }

    setSpeechError(null);
    const started = voiceService.startListening({
      onStart: () => {
        setIsListening(true);
        setAssistantState("LISTENING");
      },
      onResult: (text, isFinal) => {
        setTranscript(text);
        if (isFinal && text.trim()) {
          setIsListening(false);
          processQuery(text);
        }
      },
      onError: (err) => {
        setIsListening(false);
        setAssistantState("IDLE");
        setSpeechError(err);
      },
      onEnd: () => {
        setIsListening(false);
        if (assistantState === "LISTENING") {
          setAssistantState("IDLE");
        }
      },
    });

    if (!started) {
      setIsListening(false);
      setAssistantState("IDLE");
    }
  };

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputMessage.trim()) return;
    const query = inputMessage;
    setInputMessage("");
    processQuery(query);
  };

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    voiceService.setMuted(next);
  };

  return (
    <div className="space-y-6">
      {/* Hackathon Simulation Badge */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs text-indigo-900">
        <div className="flex items-center gap-2">
          <span className="flex h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="font-semibold text-slate-900">
            StudyMate Voice
          </span>
          <span className="text-indigo-300/80">
            · Your conversational study companion
          </span>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggleMute}
            className="flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs text-indigo-800 transition hover:bg-indigo-100"
            title={isMuted ? "Unmute speech audio" : "Mute speech audio"}
          >
            {isMuted ? "🔇 Voice Muted" : "🔊 Voice Audio Active"}
          </button>
          {onOpenDashboard && (
            <button
              type="button"
              onClick={onOpenDashboard}
              className="text-xs font-medium text-indigo-700 underline hover:text-indigo-900 transition"
            >
              Open Dashboard →
            </button>
          )}
        </div>
      </div>

      {/* Active Focus Session Timer (if active) */}
      {focusSession.isActive && (
        <FocusTimer
          session={focusSession}
          onPause={handlePauseSession}
          onResume={handleResumeSession}
          onFinish={handleFinishSession}
        />
      )}

      {/* Assistant Voice Orb Hero */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <VoiceOrb
          state={assistantState}
          onToggleListening={toggleListening}
          isListening={isListening}
        />

        {/* Live Speech Transcript */}
        {transcript && (
          <div className="mt-3 rounded-lg border border-sky-500/30 bg-sky-950/30 px-4 py-2 text-center text-sm text-sky-200 animate-pulse">
            &ldquo;{transcript}&rdquo;
          </div>
        )}

        {/* Speech Error Banner (Graceful Fallback) */}
        {speechError && (
          <div className="mt-3 rounded-lg border border-amber-800/60 bg-amber-950/40 p-3 text-center text-xs text-amber-200">
            {speechError}
          </div>
        )}

        {/* Quick Command Suggestion Chips */}
        <QuickCommands
          onSelectCommand={processQuery}
          disabled={assistantState === "THINKING"}
        />
      </div>

      {/* Conversational Stream & Message List */}
      <section
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        aria-label="Conversation with StudyMate Voice"
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
            Conversational Stream
          </h2>
          <span className="text-xs text-slate-500">
            {messages.length} message{messages.length === 1 ? "" : "s"}
          </span>
        </div>

        {/* Messages Container */}
        <div className="max-h-96 overflow-y-auto space-y-4 pr-1">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.sender === "user" ? "items-end" : "items-start"
              }`}
            >
              <div className="flex items-center gap-2 mb-1 px-1">
                <span className="text-[11px] font-medium text-slate-400">
                  {msg.sender === "user" ? "You" : "StudyMate"}
                </span>
                <span className="text-[10px] text-slate-500">{msg.timestamp}</span>
              </div>

              <div
                className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-md ${
                  msg.sender === "user"
                    ? "bg-indigo-600 text-white rounded-br-none"
                    : "border border-slate-200 bg-slate-50 text-slate-900 rounded-bl-none"
                }`}
              >
                <p className="whitespace-pre-line">{msg.text}</p>

                {/* Attached Interactive Action Cards */}
                {msg.actionCard === "STUDY_PLAN" && (
                  <StudyPlanCard
                    topic={msg.cardData?.topic}
                    durationMinutes={msg.cardData?.durationMinutes}
                    problemsCount={msg.cardData?.problemsCount}
                    onStartSession={handleStartSession}
                  />
                )}

                {msg.actionCard === "PROGRESS" && (
                  <ProgressCard stats={getAggregatedStats()} />
                )}

                {msg.actionCard === "RECOMMENDATION" && (
                  <RecommendationCard
                    problems={
                      msg.cardData?.problems || DEFAULT_RECOMMENDED_PROBLEMS
                    }
                  />
                )}

                {msg.actionCard === "TASKS" && (
                  <TaskListCard
                    tasks={tasks}
                    onToggleTask={handleToggleTask}
                    onDeleteTask={handleDeleteTask}
                  />
                )}
              </div>
            </div>
          ))}

          {assistantState === "THINKING" && (
            <div className="flex items-start flex-col">
              <div className="flex items-center gap-2 mb-1 px-1">
                <span className="text-[11px] font-medium text-slate-400">StudyMate</span>
              </div>
              <div className="rounded-2xl border border-slate-700/80 bg-slate-800/90 px-4 py-3 text-slate-400 rounded-bl-none">
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 animate-bounce rounded-full bg-indigo-400" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-indigo-400 [animation-delay:0.2s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-indigo-400 [animation-delay:0.4s]" />
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Bar with Text + Mic Controls */}
        <form onSubmit={handleTextSubmit} className="mt-4 flex gap-2">
          <div className="relative flex-1">
            <input
              type="text"
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              placeholder="Ask anything (e.g. 'What should I study today?', 'Start session')..."
              aria-label="Ask StudyMate Voice"
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 pr-10 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <button
            type="button"
            onClick={toggleListening}
            aria-label={isListening ? "Stop voice listening" : "Start voice listening"}
            className={`flex items-center justify-center rounded-xl px-4 py-3 text-white transition ${
              isListening
                ? "bg-red-600 animate-pulse hover:bg-red-700 shadow-lg shadow-red-600/30"
                : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:border-slate-300"
            }`}
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"
              />
            </svg>
          </button>

          <button
            type="submit"
            disabled={!inputMessage.trim()}
            className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-400 disabled:opacity-40 transition"
          >
            <span>Send</span>
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M14 5l7 7m0 0l-7 7m7-7H3"
              />
            </svg>
          </button>
        </form>
      </section>

      {/* Task List Panel (Persistent Study Tasks) */}
      <TaskListCard
        tasks={tasks}
        onToggleTask={handleToggleTask}
        onDeleteTask={handleDeleteTask}
      />
    </div>
  );
}
