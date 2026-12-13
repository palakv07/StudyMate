interface QuickCommandsProps {
  onSelectCommand: (cmd: string) => void;
  disabled?: boolean;
}

const COMMANDS = [
  { label: "Study plan", query: "What should I study today?", icon: "📋" },
  { label: "My progress", query: "How am I doing?", icon: "📊" },
  { label: "What to practise", query: "What should I practice?", icon: "🎯" },
  { label: "Start 25 min session", query: "Start a 25 minute study session", icon: "⏱️" },
  { label: "Add a task", query: "Add Java practice tomorrow", icon: "✍️" },
  { label: "Reminder", query: "Remind me to practice binary search", icon: "🔔" },
];

export default function QuickCommands({ onSelectCommand, disabled = false }: QuickCommandsProps) {
  return (
    <div className="mt-5">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Try saying</p>
      <div className="flex flex-wrap gap-2">
        {COMMANDS.map((item) => (
          <button
            key={item.label}
            type="button"
            disabled={disabled}
            onClick={() => onSelectCommand(item.query)}
            className="btn !rounded-full !px-3 !py-1.5 !text-xs hover:!border-brand-400 hover:!bg-brand-50"
          >
            <span aria-hidden>{item.icon}</span>
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}
