/**
 * How much help the stoichiometry mode gives, from most to least.
 *
 * Level 1 hands over every conversion factor as a card; level 2 has the
 * student work out the route on the stoichiometry map and build each factor
 * first. More levels slot in here as they are built.
 */
export const STOICH_LEVELS = [
  { id: 1, label: 'Factors given', note: 'Every conversion factor is on a card; set up the table.' },
  { id: 2, label: 'Build the map', note: 'Plan the route on the stoichiometry map and build each factor yourself.' },
];
export const MAX_LEVEL = STOICH_LEVELS.length;

export function LevelBar({ level, onChange }) {
  return (
    <nav className="level-bar" aria-label="How much help">
      <span className="level-label">Help</span>
      <div className="seg">
        {STOICH_LEVELS.map((l) => (
          <button
            key={l.id}
            type="button"
            className={`seg-btn${level === l.id ? ' active' : ''}`}
            aria-pressed={level === l.id}
            title={l.note}
            onClick={() => onChange(l.id)}
          >
            {l.id} · {l.label}
          </button>
        ))}
      </div>
    </nav>
  );
}

/**
 * Shown after a run of questions solved without a wrong check: suggest the
 * next level, never force it. "Not yet" starts the count again.
 */
export function FadePrompt({ level, streak, onAccept, onDecline }) {
  const next = STOICH_LEVELS.find((l) => l.id === level + 1);
  if (!next) return null;
  return (
    <div className="msg msg-fade" role="status">
      <strong className="msg-title">
        {streak} in a row, first try. Ready for less help?
      </strong>
      <span>
        Level {next.id}, <em>{next.label}</em>: {next.note}
      </span>
      <span className="fade-actions">
        <button type="button" className="btn primary" onClick={onAccept}>
          Try level {next.id}
        </button>
        <button type="button" className="btn" onClick={onDecline}>
          Not yet
        </button>
      </span>
    </div>
  );
}
