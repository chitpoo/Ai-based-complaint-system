import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import client, { errorMessage } from '../api/client.js';
import { AnonymousBadge, CategoryText, PriorityBadge, StatusBadge } from '../components/Badges.jsx';
import { ErrorAlert, Loading } from '../components/Feedback.jsx';
import Icon from '../components/Icons.jsx';
import Timeline from '../components/Timeline.jsx';
import { homeFor, useAuth } from '../context/AuthContext.jsx';
import { formatDate, nextStatuses, titleCase } from '../utils/format.js';

/** Offers only the moves allowed from the current status; the backend re-checks every one. */
function StatusForm({ grievance, role, onUpdated }) {
  const options = nextStatuses(grievance.status, role);
  const [status, setStatus] = useState(options[0] || '');
  const [remark, setRemark] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setStatus(options[0] || '');
    setRemark('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grievance.status]);

  if (!options.length) {
    return <p className="text-muted mb-0">No status change is available from “{titleCase(grievance.status)}”.</p>;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await client.put(`/grievances/${grievance.id}/status`, { status, remark: remark.trim() || null });
      await onUpdated();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <ErrorAlert message={error} />
      <div className="mb-3">
        <label className="form-label" htmlFor="status">Move to</label>
        <select id="status" className="form-select" value={status} onChange={(e) => setStatus(e.target.value)}>
          {options.map((option) => (
            <option key={option} value={option}>{titleCase(option)}</option>
          ))}
        </select>
      </div>
      <div className="mb-3">
        <label className="form-label" htmlFor="remark">Remark (optional)</label>
        <textarea id="remark" className="form-control" rows={2} maxLength={500}
          value={remark} onChange={(e) => setRemark(e.target.value)} />
      </div>
      <button type="submit" className="btn btn-primary" disabled={busy}>
        {busy ? 'Updating…' : 'Update status'}
      </button>
    </form>
  );
}

/** Shown to admins for grievances saved while the AI was down, so they need not be routed by hand. */
function ReclassifyPanel({ grievance, onUpdated }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setError('');
    setBusy(true);
    try {
      await client.post(`/grievances/${grievance.id}/reclassify`);
      await onUpdated();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card mb-4">
      <div className="card-body p-4">
        <h2 className="section-title">Awaiting review</h2>
        <p className="text-muted small">
          The AI did not classify this grievance, usually because it was not running at submission.
          You can ask it again, or route the grievance by hand from the All grievances tab.
        </p>
        <ErrorAlert message={error} />
        <button type="button" className="btn btn-outline-primary" disabled={busy} onClick={run}>
          {busy ? 'Asking the AI…' : 'Run AI classification again'}
        </button>
      </div>
    </div>
  );
}

/** Shown to the student on a RESOLVED grievance: they decide whether it is really fixed. */
function ConfirmPanel({ grievance, onUpdated }) {
  const [mode, setMode] = useState(null); // null | 'yes' | 'no'
  const [rating, setRating] = useState(0);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lastChance = grievance.reopenCount >= 1;

  const send = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await client.post(`/grievances/${grievance.id}/confirm`, {
        resolved: mode === 'yes', reason: reason.trim() || null, rating: mode === 'yes' && rating ? rating : null,
      });
      await onUpdated();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card mb-4">
      <div className="card-body p-4">
        <h2 className="section-title">Was this actually fixed?</h2>
        <p className="text-muted small">
          The department marked this grievance resolved. Tell us if it really is. If you don't answer,
          it closes by itself 7 days after it was resolved.
        </p>
        <ErrorAlert message={error} />
        <div className="d-flex gap-2 mb-3">
          <button type="button" className={`btn ${mode === 'yes' ? 'btn-primary' : 'btn-outline-primary'}`}
            onClick={() => setMode('yes')}>Yes, it's fixed</button>
          <button type="button" className={`btn ${mode === 'no' ? 'btn-danger' : 'btn-outline-danger'}`}
            onClick={() => setMode('no')}>No, still a problem</button>
        </div>
        {mode && (
          <form onSubmit={send}>
            {mode === 'yes' && (
              <div className="mb-3">
                <div className="form-label small">How happy are you with how it was handled? (optional)</div>
                <div role="radiogroup" aria-label="Rating from 1 to 5" className="d-flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" role="radio" aria-checked={rating === n}
                      aria-label={`${n} out of 5`}
                      className={`btn btn-sm ${n <= rating ? 'btn-warning' : 'btn-outline-secondary'}`}
                      onClick={() => setRating(rating === n ? 0 : n)}>★</button>
                  ))}
                </div>
              </div>
            )}
            <div className="mb-3">
              <label className="form-label small" htmlFor="confirm-reason">
                {mode === 'no' ? 'What is still wrong?' : 'Comment (optional)'}
              </label>
              <textarea id="confirm-reason" className="form-control" rows={3} maxLength={500}
                required={mode === 'no'} value={reason} onChange={(e) => setReason(e.target.value)} />
              {mode === 'no' && (
                <div className="form-text">
                  {lastChance
                    ? 'This has already been sent back once, so it will now go to the admin.'
                    : 'It goes back to the department to work on again.'}
                </div>
              )}
            </div>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Sending…' : mode === 'yes' ? 'Confirm and close' : 'Send it back'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function GrievanceDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const [grievance, setGrievance] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setGrievance((await client.get(`/grievances/${id}`)).data);
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [id]);

  useEffect(() => {
    setGrievance(null);
    load();
  }, [load]);

  const canUpdate = user.role === 'OFFICER' || user.role === 'ADMIN';
  const canReclassify = (g) => user.role === 'ADMIN' && g.category === 'UNCLASSIFIED' && !g.departmentName
    && !['RESOLVED', 'CLOSED'].includes(g.status);
  const back = (
    <Link className="d-inline-flex align-items-center gap-1" to={homeFor(user.role)}>
      <Icon name="arrowLeft" size={16} /> Back to list
    </Link>
  );

  if (error && !grievance) return <>{back}<div className="mt-3"><ErrorAlert message={error} /></div></>;
  if (!grievance) return <Loading />;

  const steps = grievance.statusHistory.map((h) => ({
    status: h.newStatus, from: h.oldStatus, at: h.at, by: h.changedBy, remark: h.remark,
  }));

  return (
    <>
      <div className="mb-3">{back}</div>
      <div className="row g-4">
        <div className="col-lg-7">
          <div className="card">
            <div className="card-body p-4">
              <div className="d-flex justify-content-between align-items-start gap-3 mb-3">
                <div>
                  <div className="tracking-id text-muted mb-1">{grievance.trackingId}</div>
                  <h1 className="h4 mb-0">{grievance.title}</h1>
                </div>
                <StatusBadge status={grievance.status} />
              </div>
              <p className="description mb-4">{grievance.description}</p>
              <hr className="text-muted opacity-25" />
              <dl className="row mb-0 detail-list">
                <dt className="col-sm-4">Category</dt>
                <dd className="col-sm-8">
                  <CategoryText category={grievance.category} />
                  {grievance.aiConfidence != null && (
                    <span className="text-muted small"> · AI confidence {Math.round(grievance.aiConfidence * 100)}%</span>
                  )}
                </dd>
                <dt className="col-sm-4">Priority</dt>
                <dd className="col-sm-8"><PriorityBadge priority={grievance.priority} /></dd>
                <dt className="col-sm-4">Department</dt>
                <dd className="col-sm-8">{grievance.departmentName || <span className="text-muted">Not routed yet</span>}</dd>
                {grievance.officerName && (
                  <>
                    <dt className="col-sm-4">Officer</dt>
                    <dd className="col-sm-8">{grievance.officerName}</dd>
                  </>
                )}
                <dt className="col-sm-4">Submitted by</dt>
                <dd className="col-sm-8">
                  {grievance.anonymous ? (
                    <>
                      <AnonymousBadge />
                      {/* The server sends the real name only to the owner and to admins. */}
                      {grievance.submittedBy !== 'Anonymous' && (
                        <span className="ms-2">
                          {grievance.submittedBy}
                          <span className="text-muted small">
                            {user.role === 'ADMIN' ? ' · visible to admins only' : ' · officers do not see your name'}
                          </span>
                        </span>
                      )}
                    </>
                  ) : grievance.submittedBy}
                </dd>
                <dt className="col-sm-4">Submitted</dt>
                <dd className="col-sm-8">{formatDate(grievance.createdAt)}</dd>
                {grievance.escalated && (
                  <>
                    <dt className="col-sm-4">Escalated</dt>
                    <dd className="col-sm-8">{formatDate(grievance.escalatedAt)}</dd>
                  </>
                )}
                {grievance.resolvedAt && (
                  <>
                    <dt className="col-sm-4">Resolved</dt>
                    <dd className="col-sm-8">{formatDate(grievance.resolvedAt)}</dd>
                  </>
                )}
                {grievance.rating != null && (
                  <>
                    <dt className="col-sm-4">Student rating</dt>
                    <dd className="col-sm-8">{'★'.repeat(grievance.rating)}{'☆'.repeat(5 - grievance.rating)} ({grievance.rating}/5)</dd>
                  </>
                )}
                {grievance.reopenCount > 0 && (
                  <>
                    <dt className="col-sm-4">Sent back</dt>
                    <dd className="col-sm-8">{grievance.reopenCount} time{grievance.reopenCount > 1 ? 's' : ''} by the student</dd>
                  </>
                )}
              </dl>
            </div>
          </div>
        </div>
        <div className="col-lg-5">
          {user.role === 'USER' && grievance.status === 'RESOLVED' && (
            <ConfirmPanel grievance={grievance} onUpdated={load} />
          )}
          {canReclassify(grievance) && <ReclassifyPanel grievance={grievance} onUpdated={load} />}
          {canUpdate && (
            <div className="card mb-4">
              <div className="card-body p-4">
                <h2 className="section-title">Update status</h2>
                <StatusForm grievance={grievance} role={user.role} onUpdated={load} />
              </div>
            </div>
          )}
          <div className="card">
            <div className="card-body p-4">
              <h2 className="section-title">History</h2>
              <Timeline steps={steps} />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
