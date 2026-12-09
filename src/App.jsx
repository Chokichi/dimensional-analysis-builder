import { useCallback, useEffect, useRef, useState } from 'react';
import { DragProvider } from './lib/dnd.jsx';
import { CardFace } from './components/Card.jsx';
import InstructorPanel from './components/InstructorPanel.jsx';
import ConvertMode from './modes/ConvertMode.jsx';
import StoichMode from './modes/StoichMode.jsx';
import StoichPlanMode from './modes/StoichPlanMode.jsx';
import { FadePrompt, LevelBar, MAX_LEVEL } from './components/Levels.jsx';
import { DEFAULT_ENABLED_IDS } from './data/conversionFactors.js';
import { DEFAULT_REACTION_IDS } from './data/reactions.js';
import { modeFromHash, modeFromUrl, syncModeToUrl } from './lib/startMode.js';
import { THEMES, applyTheme, readTheme, saveTheme } from './lib/theme.js';

const STORE_KEY = 'dimensional-analysis-builder.v2';

const DEFAULT_OPTIONS = {
  showCancellation: true,
  liveFeedback: false,
  showStepCount: false,
  showDistractors: true,
  source: 'mixed', // 'presets' | 'generated' | 'mixed'
  genSteps: 0,
  stoichKinds: ['basic', 'limiting', 'molarity', 'volume', 'gas'],
  fadeAfter: 3, // clean solves in a row before suggesting less help; 0 = never
};

const MODES = [
  ['convert', 'Unit conversion'],
  ['stoich', 'Stoichiometry'],
];

function loadStored() {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY)) ?? {};
  } catch {
    return {};
  }
}

/**
 * The shell: mode switch, header controls, instructor drawer and the drag
 * layer. Each mode owns its own problem and conversion chains.
 */
export default function App() {
  const stored = useRef(loadStored()).current;

  // ?m= wins over whatever was last used on this device, so a link always
  // opens where the teacher meant it to.
  const [mode, setMode] = useState(() => modeFromUrl() ?? stored.mode ?? 'convert');
  const [enabledIds, setEnabledIds] = useState(stored.enabledIds ?? DEFAULT_ENABLED_IDS);
  const [reactionIds, setReactionIds] = useState(stored.reactionIds ?? DEFAULT_REACTION_IDS);
  const [options, setOptions] = useState({ ...DEFAULT_OPTIONS, ...(stored.options ?? {}) });
  const [stoichLevel, setStoichLevel] = useState(() =>
    Math.min(Math.max(stored.stoichLevel ?? 1, 1), MAX_LEVEL)
  );
  // Questions solved in a row without a wrong check, at the current level.
  const [streak, setStreak] = useState({ count: 0, last: null });
  const [theme, setTheme] = useState(readTheme);
  const [nudge, setNudge] = useState(null);
  const [panelOpen, setPanelOpen] = useState(false);

  // Whichever mode is on screen hands these up so the header can drive it.
  const active = useRef({});
  const registerChain = useCallback((api) => {
    active.current = api;
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORE_KEY,
        JSON.stringify({ mode, enabledIds, reactionIds, options, stoichLevel })
      );
    } catch {
      /* private browsing, quota -- settings just will not persist */
    }
  }, [mode, enabledIds, reactionIds, options, stoichLevel]);

  useEffect(() => {
    applyTheme(theme);
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    syncModeToUrl(mode);
  }, [mode]);

  // Editing the hash by hand (or following an in-page #s link) switches mode.
  useEffect(() => {
    const onHash = () => {
      const m = modeFromHash();
      if (m) setMode(m);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (!nudge) return undefined;
    const t = setTimeout(() => setNudge(null), 5000);
    return () => clearTimeout(t);
  }, [nudge]);

  // A re-check of an already-solved question must not count twice.
  const onSolved = useCallback((clean, problemId) => {
    setStreak((s) =>
      s.last === problemId ? s : { count: clean ? s.count + 1 : 0, last: problemId }
    );
  }, []);
  const changeLevel = useCallback((level) => {
    setStoichLevel(level);
    setStreak({ count: 0, last: null });
  }, []);
  const fadeAfter = options.fadeAfter ?? 3;
  const suggestFade =
    mode === 'stoich' && fadeAfter > 0 && streak.count >= fadeAfter && stoichLevel < MAX_LEVEL;

  const onDrop = useCallback((slotId, card, source) => {
    active.current.chain?.handleDrop?.(slotId, card, source);
    active.current.handleDrop?.(slotId, card, source);
  }, []);
  const onClear = useCallback((slotId) => {
    active.current.chain?.clearSlot?.(slotId);
    active.current.clearSlot?.(slotId);
  }, []);

  return (
    <DragProvider
      onDrop={onDrop}
      onClear={onClear}
      renderCard={(card) => (
        <CardFace card={card} tone={card.kind === 'value' ? 'value' : 'factor'} />
      )}
    >
      <div className="app">
        <header className="app-head">
          <div>
            <h1>Dimensional Analysis Builder</h1>
            <p className="tagline">Set up the conversion, then work out the answer yourself.</p>
          </div>
          <div className="head-actions">
            <div className="seg theme-switch" role="group" aria-label="Color theme">
              {THEMES.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`seg-btn${theme === id ? ' active' : ''}`}
                  aria-pressed={theme === id}
                  title={id === 'auto' ? "Follow this device's light or dark setting" : `Always ${label.toLowerCase()}`}
                  onClick={() => setTheme(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <button type="button" className="btn" onClick={() => active.current.nextProblem?.()}>
              New problem
            </button>
            <button type="button" className="btn" onClick={() => active.current.resetWork?.()}>
              Clear table
            </button>
            <button type="button" className="btn primary" onClick={() => setPanelOpen(true)}>
              Instructor setup
            </button>
          </div>
        </header>

        <nav className="mode-switch" aria-label="Practice mode">
          {MODES.map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`mode-btn${mode === id ? ' active' : ''}`}
              aria-current={mode === id}
              onClick={() => setMode(id)}
            >
              {label}
            </button>
          ))}
        </nav>

        {mode === 'stoich' && <LevelBar level={stoichLevel} onChange={changeLevel} />}

        {nudge && <div className="msg msg-nudge">{nudge}</div>}

        {suggestFade && (
          <FadePrompt
            level={stoichLevel}
            streak={streak.count}
            onAccept={() => changeLevel(stoichLevel + 1)}
            onDecline={() => setStreak((s) => ({ ...s, count: 0 }))}
          />
        )}

        {mode === 'convert' ? (
          <ConvertMode
            key="convert"
            enabledIds={enabledIds}
            options={options}
            registerChain={registerChain}
            onNudge={setNudge}
          />
        ) : stoichLevel === 2 ? (
          <StoichPlanMode
            key="stoich-plan"
            reactionIds={reactionIds}
            options={options}
            registerChain={registerChain}
            onNudge={setNudge}
            onSolved={onSolved}
          />
        ) : (
          <StoichMode
            key="stoich"
            reactionIds={reactionIds}
            options={options}
            registerChain={registerChain}
            onNudge={setNudge}
            onSolved={onSolved}
          />
        )}

        <footer className="app-foot">
          Drag a card, or tap it and then tap a slot. Tap a card already in the table to take
          it back out.
        </footer>

        <InstructorPanel
          open={panelOpen}
          onClose={() => setPanelOpen(false)}
          mode={mode}
          enabledIds={enabledIds}
          setEnabledIds={setEnabledIds}
          reactionIds={reactionIds}
          setReactionIds={setReactionIds}
          options={options}
          setOptions={setOptions}
          onSelectProblem={(p) => {
            active.current.chooseProblem?.(p);
            setPanelOpen(false);
          }}
          onGenerate={(steps) => {
            active.current.nextProblem?.(steps);
            setPanelOpen(false);
          }}
        />
      </div>
    </DragProvider>
  );
}
