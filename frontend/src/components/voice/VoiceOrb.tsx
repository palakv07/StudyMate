export type AssistantState = "IDLE" | "LISTENING" | "THINKING" | "RESPONDING";

interface VoiceOrbProps {
  state: AssistantState;
  onToggleListening: () => void;
  isListening: boolean;
  disabled?: boolean;
}

export default function VoiceOrb({
  state,
  onToggleListening,
  isListening,
  disabled = false,
}: VoiceOrbProps) {
  const getStateColors = () => {
    switch (state) {
      case "LISTENING":
        return {
          glow: "from-sky-500 via-cyan-400 to-indigo-500",
          shadow: "shadow-[0_0_50px_rgba(56,189,248,0.6)]",
          border: "border-sky-300",
          ring: "animate-ping bg-sky-400/20",
          label: "Listening...",
          subtext: "Speak your study query or command",
          badgeColor: "bg-sky-500/20 text-sky-300 border-sky-500/40",
        };
      case "THINKING":
        return {
          glow: "from-purple-500 via-pink-500 to-amber-500",
          shadow: "shadow-[0_0_50px_rgba(236,72,153,0.5)]",
          border: "border-pink-300",
          ring: "animate-pulse bg-pink-500/20",
          label: "Thinking...",
          subtext: "Analyzing progress and generating recommendation",
          badgeColor: "bg-pink-500/20 text-pink-300 border-pink-500/40",
        };
      case "RESPONDING":
        return {
          glow: "from-emerald-400 via-teal-400 to-cyan-500",
          shadow: "shadow-[0_0_50px_rgba(52,211,153,0.6)]",
          border: "border-emerald-300",
          ring: "animate-pulse bg-emerald-400/25",
          label: "StudyMate Speaking",
          subtext: "Voice response active",
          badgeColor: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
        };
      case "IDLE":
      default:
        return {
          glow: "from-indigo-600 via-blue-500 to-purple-600",
          shadow: "shadow-[0_0_35px_rgba(99,102,241,0.35)]",
          border: "border-indigo-400/40",
          ring: "animate-none",
          label: "StudyMate Assistant",
          subtext: "Tap the orb or mic to speak · Or type below",
          badgeColor: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30",
        };
    }
  };

  const style = getStateColors();

  return (
    <div className="flex flex-col items-center justify-center py-4">
      {/* Outer Pulse Rings */}
      <div className="relative flex items-center justify-center">
        {/* Ring 1 */}
        <div
          className={`absolute h-36 w-36 rounded-full transition-all duration-700 sm:h-44 sm:w-44 ${
            state !== "IDLE" ? style.ring : "opacity-0"
          }`}
        />

        {/* Ring 2 for active states */}
        {state === "LISTENING" && (
          <div className="absolute h-48 w-48 animate-pulse rounded-full bg-cyan-500/10 sm:h-56 sm:w-56" />
        )}

        {/* Main Orb Button */}
        <button
          type="button"
          onClick={onToggleListening}
          disabled={disabled}
          aria-label={`Voice assistant orb - status: ${state}. Click to ${
            isListening ? "stop listening" : "start listening"
          }`}
          className={`group relative flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-tr ${
            style.glow
          } ${style.shadow} border-2 ${
            style.border
          } transition-all duration-500 focus:outline-none focus:ring-4 focus:ring-indigo-400/50 sm:h-32 sm:w-32 ${
            state === "LISTENING" ? "scale-105" : "hover:scale-105"
          }`}
        >
          {/* Inner glass layer */}
          <div className="flex h-full w-full items-center justify-center rounded-full bg-slate-950/30 backdrop-blur-sm transition-opacity">
            {state === "LISTENING" ? (
              <div className="flex items-center gap-1">
                <span className="h-6 w-1 animate-[bounce_1s_infinite_100ms] rounded-full bg-white" />
                <span className="h-9 w-1 animate-[bounce_1s_infinite_200ms] rounded-full bg-white" />
                <span className="h-11 w-1 animate-[bounce_1s_infinite_300ms] rounded-full bg-white" />
                <span className="h-9 w-1 animate-[bounce_1s_infinite_400ms] rounded-full bg-white" />
                <span className="h-6 w-1 animate-[bounce_1s_infinite_500ms] rounded-full bg-white" />
              </div>
            ) : state === "THINKING" ? (
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/30 border-t-white" />
            ) : state === "RESPONDING" ? (
              <svg
                className="h-10 w-10 text-white animate-pulse"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z"
                />
              </svg>
            ) : (
              <svg
                className="h-10 w-10 text-white/90 transition-transform group-hover:scale-110"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"
                />
              </svg>
            )}
          </div>
        </button>
      </div>

      {/* Status Badges */}
      <div className="mt-4 flex flex-col items-center text-center">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wider ${style.badgeColor}`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              state === "LISTENING"
                ? "bg-sky-400 animate-ping"
                : state === "THINKING"
                ? "bg-pink-400 animate-pulse"
                : state === "RESPONDING"
                ? "bg-emerald-400"
                : "bg-indigo-400"
            }`}
          />
          {style.label}
        </span>
        <p className="mt-1.5 text-xs text-slate-400">{style.subtext}</p>
      </div>
    </div>
  );
}
