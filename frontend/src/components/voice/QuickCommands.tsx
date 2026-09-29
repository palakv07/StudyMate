interface QuickCommandsProps {
  onSelectCommand: (cmd: string) => void;
  disabled?: boolean;
}

const COMMANDS = [
  { label: "Study Plan", query: "What should I study today?", icon: "📋" },
  { label: "My Progress", query: "How am I doing?", icon: "📊" },
  { label: "Practice Recs", query: "What should I practice?", icon: "🎯" },
  { label: "Start Session", query: "Start my study session", icon: "⏱️" },
  { label: "Add Task", query: "Add Java practice tomorrow", icon: "✍️" },
  { label: "Binary Search Reminder", query: "Remind me to practice binary search", icon: "🔔" },
];

export default function QuickCommands({
  onSelectCommand,
  disabled = false,
}: QuickCommandsProps) {
  return (
    <div className="mt-4">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
          Suggested Conversational Commands
        </span>
        <span className="text-[10px] text-slate-500 hidden sm:inline">
          Tap to simulate speech / prompt
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {COMMANDS.map((item) => (
          <button
            key={item.label}
            type="button"
            disabled={disabled}
            onClick={() => onSelectCommand(item.query)}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs text-slate-600 shadow-sm transition hover:border-indigo-400 hover:bg-indigo-50 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-400 disabled:opacity-50"
          >
            <span>{item.icon}</span>
            <span>{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
