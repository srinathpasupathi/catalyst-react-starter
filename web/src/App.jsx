import { useEffect, useRef, useState } from 'react';
import { Link, Route, Routes, useLocation, useNavigate, useParams } from 'react-router';
import { addTip, getTip, listTips } from './api.js';

export default function App() {
  const main = useRef(null);
  const { pathname } = useLocation();
  const shown = useRef(pathname);
  // The browser does this for real page changes. Here a screen reader would stay on a link that is gone.
  useEffect(() => {
    if (shown.current !== pathname) { main.current.focus(); window.scrollTo(0, 0); }
    shown.current = pathname;
  }, [pathname]);
  return (
    <>
      <header><Link to="/">Tips</Link></header>
      <main ref={main} tabIndex="-1">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/tips/:id" element={<TipPage />} />
          <Route path="*" element={<Missing title="There is no page here" />} />
        </Routes>
      </main>
    </>
  );
}

function Home() {
  const [tips, error] = useLoad(listTips, 'all');
  useTitle('Tips');
  return (
    <>
      <h1>Something you wish you had known sooner?</h1>
      <TipForm />
      <h2>Newest tips</h2>
      {error && <p className="error" role="alert">{error.message}</p>}
      {!tips && !error && <p className="quiet" role="status">Loading tips</p>}
      {tips?.length === 0 && <p className="quiet">No tips yet. Write the first one.</p>}
      {tips?.length > 0 && (
        <ul>
          {tips.map((tip) => (
            <li key={tip.id}>
              <Link to={`/tips/${tip.id}`}>{tip.title}</Link>
              <When ms={tip.created_ms} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function TipForm() {
  const navigate = useNavigate();
  const [draft, setDraft] = useState({ title: '', text: '', key: crypto.randomUUID() });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // The key stays the same while the text does. So pressing Publish again after a lost answer saves nothing twice.
  const change = (event) => setDraft({ ...draft, [event.target.name]: event.target.value, key: crypto.randomUUID() });

  async function publish(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const tip = await addTip(draft);
      navigate(`/tips/${tip.id}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={publish}>
      <label>Title
        <input name="title" value={draft.title} onChange={change} maxLength="80" required />
      </label>
      <label>Tip
        <textarea name="text" value={draft.text} onChange={change} maxLength="1000" rows="4" required />
      </label>
      <p className="quiet">Everybody can read what you publish.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <button disabled={busy}>{busy ? 'Publishing' : 'Publish tip'}</button>
    </form>
  );
}

function TipPage() {
  const { id } = useParams();
  const [tip, error] = useLoad(getTip, id);
  useTitle(tip ? tip.title : 'Tip');
  if (error?.status === 404) return <Missing title="There is no such tip" />;
  if (error) return <p className="error" role="alert">{error.message}</p>;
  if (!tip) return <p className="quiet" role="status">Loading tip</p>;
  return (
    <article>
      <h1>{tip.title}</h1>
      <When ms={tip.created_ms} />
      <p className="text">{tip.text}</p>
      <Link to="/">All tips</Link>
    </article>
  );
}

function Missing({ title }) {
  useTitle(title);
  return (
    <>
      <h1>{title}</h1>
      <p><Link to="/">All tips</Link></p>
    </>
  );
}

const When = ({ ms }) => (
  <time className="quiet" dateTime={new Date(ms).toISOString()}>{new Date(ms).toLocaleDateString(undefined, { dateStyle: 'medium' })}</time>
);

function useTitle(title) {
  useEffect(() => { document.title = title; }, [title]);
}

// Loads again when `key` changes and ignores an answer that comes too late.
function useLoad(load, key) {
  const [state, setState] = useState({});
  useEffect(() => {
    let current = true;
    load(key).then(
      (data) => current && setState({ key, data }),
      (error) => current && setState({ key, error }),
    );
    return () => { current = false; };
  }, [load, key]);
  return state.key === key ? [state.data, state.error] : [];
}
