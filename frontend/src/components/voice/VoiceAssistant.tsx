import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_RECOMMENDED_PROBLEMS,
  DEFAULT_STUDY_DATA,
  addLocalTask,
  deleteLocalTask,
  getFocusMinutesToday,
  getLocalTasks,
  logFocusMinutes,
  toggleLocalTask,
  type FocusSessionState,
  type StudyStats,
  type StudyTask,
} from "../../data/studyData";
import { recognizeIntent } from "../../services/intentRouter";
import { voiceService, type RecordingHandle } from "../../services/voiceService";
import { computeStreak, countSolvedToday, strongTopics } from "../../utils/stats";
import { transcribeAudio, type Problem, type RecommendResponse, type Stats } from "../../api/client";
import {
  ProgressCard,
  RecommendationCard,
  StudyPlanCard,
  TaskListCard,
} from "./ActionCards";
import FocusTimer from "./FocusTimer";
import QuickCommands from "./QuickCommands";
import VoiceOrb, { type AssistantState } from "./VoiceOrb";

const nowLabel = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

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
  serverStats?: Stats | null;
  serverProblems?: Problem[];
  serverRecs?: RecommendResponse | null;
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
  // When the browser's own speech service is unavailable/blocked we record audio ourselves
  // and transcribe it on the backend instead (starts enabled for browsers with no Web Speech, e.g. Firefox).
  const [useServerStt, setUseServerStt] = useState(
    () => !voiceService.isSpeechSupported() && voiceService.isRecordingSupported()
  );
  const recorderRef = useRef<RecordingHandle | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [focusToday, setFocusToday] = useState(() => getFocusMinutesToday());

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
      text: "Hi! I'm your StudyMate assistant. Ask about your study plan, check your progress, get problem recommendations, add study tasks, or start a focus session. You can type, or tap the mic to talk.",
      timestamp: nowLabel(),
      actionCard: "NONE",
    },
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const replyTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (replyTimer.current) window.clearTimeout(replyTimer.current);
      voiceService.stopListening();
      voiceService.stopSpeaking();
      recorderRef.current?.cancel();
    },
    []
  );

  useEffect(() => {
    setTasks(getLocalTasks());
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, assistantState]);

  // Real numbers from the backend when available; clearly-flagged sample data otherwise.
  const getAggregatedStats = useCallback((): StudyStats => {
    if (!serverStats) return DEFAULT_STUDY_DATA;
    const problems = serverProblems ?? [];
    const weak =
      serverRecs?.weak_topics?.map((w) => w.topic) ?? serverStats.weak_topics?.map((w) => w.topic) ?? [];
    return {
      solved: serverStats.solved_count,
      total: serverStats.total_problems,
      streak: computeStreak(problems),
      weakTopics: weak,
      strongTopics: strongTopics(problems),
      todaySolved: countSolvedToday(problems),
      focusMinutes: focusToday,
      averageSolveTime: serverStats.average_solve_time ?? 0,
    };
  }, [serverStats, serverProblems, serverRecs, focusToday]);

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

  const focusRef = useRef(focusSession);
  focusRef.current = focusSession;

  const handlePauseSession = useCallback(() => {
    setFocusSession((prev) => ({ ...prev, isPaused: true }));
  }, []);

  const handleResumeSession = useCallback(() => {
    setFocusSession((prev) => ({ ...prev, isPaused: false }));
  }, []);

  const handleFinishSession = useCallback((elapsedMinutes: number) => {
    setFocusSession((prev) => ({ ...prev, isActive: false, isPaused: false }));
    setFocusToday(logFocusMinutes(elapsedMinutes));
    setMessages((prev) => [
      ...prev,
      {
        id: `msg-${Date.now()}`,
        sender: "assistant",
        text: `Focus session complete! ${elapsedMinutes} minute(s) of focused practice logged for today.`,
        timestamp: nowLabel(),
        actionCard: "PROGRESS",
      },
    ]);
  }, []);

  // The countdown lives here (not in FocusTimer) so voice commands see real elapsed time.
  useEffect(() => {
    if (!focusSession.isActive || focusSession.isPaused) return;
    const id = window.setInterval(() => {
      setFocusSession((prev) => (prev.remainingSeconds > 0 ? { ...prev, remainingSeconds: prev.remainingSeconds - 1 } : prev));
    }, 1000);
    return () => window.clearInterval(id);
  }, [focusSession.isActive, focusSession.isPaused]);

  useEffect(() => {
    if (focusSession.isActive && focusSession.remainingSeconds === 0) {
      voiceService.speak("Your focus session is complete. Nice work!");
      handleFinishSession(Math.round(focusSession.totalSeconds / 60));
    }
  }, [focusSession.isActive, focusSession.remainingSeconds, focusSession.totalSeconds, handleFinishSession]);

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
        timestamp: nowLabel(),
      };

      setMessages((prev) => [...prev, userMsg]);
      setAssistantState("THINKING");

      // Short delay for realistic assistant feel
      if (replyTimer.current) window.clearTimeout(replyTimer.current);
      replyTimer.current = window.setTimeout(() => {
        const focusSession = focusRef.current;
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
                  ? serverRecs.recommendations.map((r) => ({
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
          timestamp: nowLabel(),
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
      serverRecs,
      handleStartSession,
      handlePauseSession,
      handleResumeSession,
      handleFinishSession,
    ]
  );

  // --- Server-side transcription fallback ---------------------------------------------
  const finishServerRecording = useCallback(async () => {
    const rec = recorderRef.current;
    if (!rec) return;
    recorderRef.current = null;
    setIsListening(false);
    setAssistantState("THINKING");
    try {
      const wav = await rec.stop();
      const text = await transcribeAudio(wav);
      if (!text) {
        setSpeechError("I couldn't make out any speech. Tap the mic and try again, or type your command.");
        setAssistantState("IDLE");
        return;
      }
      setTranscript(text);
      processQuery(text);
    } catch (e) {
      setSpeechError(e instanceof Error ? e.message : "Transcription failed. You can type your command instead.");
      setAssistantState("IDLE");
    }
  }, [processQuery]);

  const finishRecordingRef = useRef(finishServerRecording);
  finishRecordingRef.current = finishServerRecording;

  const toggleServerRecording = async () => {
    if (recorderRef.current) {
      await finishServerRecording(); // second tap = stop and send
      return;
    }
    setSpeechError(null);
    setTranscript("");
    try {
      recorderRef.current = await voiceService.startRecording(12000, () => void finishRecordingRef.current());
      setIsListening(true);
      setAssistantState("LISTENING");
    } catch (e) {
      const denied = e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError");
      setSpeechError(
        denied
          ? "Microphone access was blocked. Allow it for this site in your browser settings, or type your command."
          : "Couldn't start the microphone. Check that one is connected, or type your command."
      );
      setIsListening(false);
      setAssistantState("IDLE");
    }
  };

  // Speech Recognition Toggle
  const toggleListening = () => {
    if (useServerStt) {
      void toggleServerRecording();
      return;
    }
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
      onError: (err, code) => {
        setIsListening(false);
        setAssistantState("IDLE");
        const canFallBack = (code === "network" || code === "unsupported") && voiceService.isRecordingSupported();
        if (canFallBack) {
          setUseServerStt(true);
          setSpeechError(
            "Your browser's speech service couldn't connect (common in Brave, some Chromium builds, or behind a VPN/firewall), so I've switched to StudyMate's own transcription. Tap the mic, speak, then tap it again to send."
          );
        } else {
          setSpeechError(err);
        }
      },
      onEnd: () => {
        setIsListening(false);
        setAssistantState((s) => (s === "LISTENING" ? "IDLE" : s));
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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs shadow-sm">
        <div className="flex items-center gap-2">
          <span className="flex h-2 w-2 rounded-full bg-brand-500 animate-pulse" aria-hidden />
          <span className="font-semibold text-slate-900">StudyMate Voice</span>
          <span className="text-slate-500">· Your conversational study companion</span>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggleMute}
            className="btn !px-2.5 !py-1 !text-xs"
            title={isMuted ? "Unmute speech audio" : "Mute speech audio"}
          >
            {isMuted ? "🔇 Voice muted" : "🔊 Voice on"}
          </button>
          {onOpenDashboard && (
            <button
              type="button"
              onClick={onOpenDashboard}
              className="text-xs font-medium text-brand-700 underline hover:text-brand-900"
            >
              Open dashboard →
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
      <div className="card">
        <VoiceOrb
          state={assistantState}
          onToggleListening={toggleListening}
          isListening={isListening}
        />

        {/* Live Speech Transcript */}
        {transcript && (
          <div className="alert alert-info mt-3 justify-center animate-pulse">
            &ldquo;{transcript}&rdquo;
          </div>
        )}

        {/* Speech Error Banner (Graceful Fallback) */}
        {speechError && (
          <div className="alert alert-warn mt-3 justify-center text-xs" role="alert">
            {speechError}
          </div>
        )}

        {/* Quick Command Suggestion Chips */}
        <QuickCommands
          onSelectCommand={processQuery}
          disabled={assistantState === "THINKING"}
        />
      </div>

      {/* Conversation & Message List */}
      <section
        className="card"
        aria-label="Conversation with StudyMate"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
            Conversation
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
                <span className="text-[10px] text-slate-400">{msg.timestamp}</span>
              </div>

              <div
                className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
                  msg.sender === "user"
                    ? "bg-brand-600 text-white rounded-br-none"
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
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 rounded-bl-none">
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 animate-bounce rounded-full bg-brand-500" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-brand-500 [animation-delay:0.2s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-brand-500 [animation-delay:0.4s]" />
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
              className="input !py-3"
            />
          </div>

          <button
            type="button"
            onClick={toggleListening}
            aria-label={isListening ? "Stop voice listening" : "Start voice listening"}
            className={`btn !px-4 !py-3 ${
              isListening ? "!border-red-600 !bg-red-600 !text-white animate-pulse hover:!bg-red-700" : ""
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
            className="btn btn-primary !px-5"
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
