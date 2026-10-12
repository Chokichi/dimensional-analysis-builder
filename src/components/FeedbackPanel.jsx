/**
 * Two kinds of feedback live here:
 *  - `issues`  : live structural notes about the table as it is being built
 *                (mismatched factor halves, units that do not cancel)
 *  - `result`  : the verdict after the student checks a typed answer
 */
export default function FeedbackPanel({ issues, result, nudge }) {
  const errors = issues.filter((i) => i.level === 'error');
  const notes = issues.filter((i) => i.level === 'redundant');
  const infos = issues.filter((i) => i.level === 'info');

  return (
    <div className="feedback">
      {nudge && <div className="msg msg-nudge">{nudge}</div>}

      {result && (
        <div className={`msg msg-${result.status}`}>
          <strong className="msg-title">{result.title}</strong>
          <span>{result.message}</span>
          {result.hints?.length > 0 && (
            <ul className="hint-list">
              {result.hints.map((h, i) => (
                <li key={i}>{h}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {errors.map((e, i) => (
        <div className="msg msg-error" key={`e${i}`}>
          <strong className="msg-title">Check this set-up</strong>
          <span>{e.message}</span>
        </div>
      ))}

      {notes.map((e, i) => (
        <div className="msg msg-note" key={`n${i}`}>
          <strong className="msg-title">Working, but longer than it needs to be</strong>
          <span>{e.message}</span>
        </div>
      ))}

      {errors.length === 0 &&
        notes.length === 0 &&
        infos.map((e, i) => (
          <div className="msg msg-info" key={`i${i}`}>
            <span>{e.message}</span>
          </div>
        ))}
    </div>
  );
}
