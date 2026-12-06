import { useId, useState } from 'react';
import { DEMO_CASES } from './demoCaseData';
import './demoCases.css';

/** A clearly labelled synthetic demonstration gallery, not real user records. */
export default function DemoCases(): JSX.Element {
  const [selectedId, setSelectedId] = useState(DEMO_CASES[0]!.id);
  const [resetCount, setResetCount] = useState(0);
  const headingId = useId();
  const detailId = useId();
  const selected = DEMO_CASES.find((item) => item.id === selectedId) ?? DEMO_CASES[0]!;

  return (
    <section className="demo-cases" aria-labelledby={headingId}>
      <div className="demo-cases-heading">
        <div>
          <p className="dash-eyebrow">Fictional demonstration</p>
          <h2 id={headingId}>Six synthetic cases for rehearsals</h2>
          <p>
            These are fictional examples for classroom testing only. They are isolated in this UI preview, contain no
            real records and do not represent real people, eligibility or outcomes.
          </p>
        </div>
        <button
          type="button"
          className="dash-button demo-reset"
          onClick={() => {
            setSelectedId(DEMO_CASES[0]!.id);
            setResetCount((count) => count + 1);
          }}
        >
          Reset demo view
        </button>
      </div>

      <div className="demo-case-grid" role="list" aria-label="Fictional demo cases">
        {DEMO_CASES.map((item) => (
          <div className="demo-case-item" role="listitem" key={item.id}>
            <button
              type="button"
              className={`demo-case-card${item.id === selected.id ? ' is-selected' : ''}`}
              aria-pressed={item.id === selected.id}
              aria-controls={detailId}
              onClick={() => setSelectedId(item.id)}
            >
              <span className="demo-case-person">{item.person}</span>
              <span className="demo-case-situation">{item.situation}</span>
              <strong>{item.title}</strong>
              <span className="demo-case-meta">
                <span>{item.documents.length} fictional documents</span>
                <span>{item.progress}% preview progress</span>
              </span>
              <span className={`demo-status demo-status-${item.status.toLowerCase().replaceAll(' ', '-')}`}>
                {item.status}
              </span>
            </button>
          </div>
        ))}
      </div>

      <div className="demo-detail" id={detailId} role="region" aria-label={`${selected.person} fictional demo details`}>
        <div className="demo-detail-head">
          <div>
            <p className="demo-detail-kicker">
              {selected.person} &middot; {selected.situation}
            </p>
            <h3>{selected.title}</h3>
            <p>{selected.nextStep}</p>
          </div>
          <span className="manual-badge">Fictional demonstration record</span>
        </div>

        <div className="demo-detail-grid">
          <section aria-labelledby={`${detailId}-documents`}>
            <h4 id={`${detailId}-documents`}>Documents</h4>
            <ul className="demo-doc-list">
              {selected.documents.map((document) => (
                <li key={document.name}>
                  <span className="demo-doc-kind">{document.kind}</span>
                  <span>{document.name}</span>
                  <span className="demo-doc-state">{document.state}</span>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby={`${detailId}-tasks`}>
            <h4 id={`${detailId}-tasks`}>Next steps</h4>
            <ul className="demo-task-list">
              {selected.tasks.map((task) => (
                <li key={task.label}>
                  <span aria-hidden="true">{task.done ? '\u2713' : '\u25cb'}</span>
                  <span>{task.label}</span>
                  <span className="visually-hidden">{task.done ? 'Completed' : 'Not completed'}</span>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby={`${detailId}-resources`}>
            <h4 id={`${detailId}-resources`}>Saved fictional resources</h4>
            <ul className="demo-resource-list">
              {selected.resources.map((resource) => (
                <li key={resource}>{resource}</li>
              ))}
            </ul>
            <p className="demo-activity">{selected.activity}</p>
          </section>
        </div>
        {resetCount > 0 ? (
          <p className="demo-reset-note" role="status">
            Demo view reset. No real account data was changed.
          </p>
        ) : null}
      </div>
    </section>
  );
}
