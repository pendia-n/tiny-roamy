import { useEffect, useRef, useState, type FormEvent } from "react";
import "./App.css";
import { RoomScene } from "./RoomScene";

type Room = { owner: string; name: string; seed: number; layout_version: number };
type Letter = { id: number; author: string; body: string; private: number; photo: number };
type RoomResult = { room: Room | null; viewer: string };

async function api<T>(route: string, room?: string, body?: unknown): Promise<T> {
  const response = await fetch('/api/' + route + (room ? '?' + new URLSearchParams({ room }) : ''), body ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  } : undefined);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Tiny Roamy could not open this room.');
  return result;
}

export default function App() {
  const [place, setPlace] = useState<RoomResult | null>(null);
  const [home, setHome] = useState<RoomResult | null>(null);
  const [letters, setLetters] = useState<Letter[]>([]);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState('');
  const [text, setText] = useState('');
  const [onlyOwner, setOnlyOwner] = useState(false);
  const board = useRef<HTMLDialogElement>(null);
  const room = place?.room;
  const guest = Boolean(room && room.owner !== place?.viewer);

  useEffect(() => {
    let live = true;
    api<RoomResult>('join').then(result => {
      if (live) { setPlace(result); setHome(result); }
    }).catch(error => { if (live) setNotice(error.message); });
    return () => { live = false; };
  }, []);

  async function visit() {
    setBusy(true);
    try {
      const result = await api<RoomResult>('visit', room?.owner);
      if (result.room) { board.current?.close(); setPlace(result); setPhoto(''); setNotice(''); }
      else setNotice('There is no other room to visit yet.');
    } catch (error) { setNotice((error as Error).message); }
    finally { setBusy(false); }
  }

  async function showBoard() {
    if (!room) return;
    setLetters([]);
    setText('');
    setOnlyOwner(false);
    setBusy(true);
    try {
      setLetters((await api<{letters: Letter[]}>('letters', room.owner)).letters);
      board.current?.showModal();
    } catch (error) { setNotice((error as Error).message); }
    finally { setBusy(false); }
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!room || busy) return;
    setBusy(true);
    try {
      const result = await api<{letters: Letter[]}>('send', room.owner, { body: text, private: onlyOwner, photo: photo || undefined });
      setLetters(result.letters);
      setPhoto('');
      setText('');
      setNotice(onlyOwner ? 'Private letter sent to the room owner.' : 'Letter added.');
    } catch (error) { setNotice((error as Error).message); }
    finally { setBusy(false); }
  }

  return <main className="roamy">
    <header><a href="https://balagan.live/">← Back to Balagan</a><h1>Tiny Roamy</h1></header>
    {room ? <>
      <h2>{guest ? room.name + '’s room' : 'Your room'}</h2>
      <nav aria-label="Room actions">
        <button disabled={busy} onClick={visit}>Visit another room</button>
        {guest && <button onClick={() => { board.current?.close(); setPlace(home); setPhoto(''); setNotice(''); }}>Go home</button>}
        <button disabled={busy} onClick={showBoard}>Open letter board</button>
      </nav>
      <RoomScene key={room.owner} seed={room.seed} onBoard={showBoard} onPostcard={guest ? image => {setPhoto(image);void showBoard();} : undefined} />
      <dialog ref={board} aria-labelledby="letters-title">
        <button className="close" onClick={() => board.current?.close()}>Close</button>
        <h2 id="letters-title">Letter board</h2>
        <p role="status">{notice}</p>
        {letters.length === 0 && <p>No visible letters yet.</p>}
        <ol>{letters.map(letter => <li key={letter.id}>
          <div>Dear {room.name}, {letter.private === 1 && <small>Owner only</small>}</div>
          <p>{letter.body}</p>
          {letter.photo === 1 && <img className="postcard" alt="Photo from inside this room" loading="lazy"
            src={'/api/photo?' + new URLSearchParams({ room: room.owner, id: String(letter.id) })} />}
          <div>Bests, {letter.author}</div>
        </li>)}</ol>
        {guest && <form onSubmit={send}>
          <label>Dear {room.name},<textarea value={text} onChange={event => setText(event.target.value)} maxLength={300} required /></label>
          <label><input type="checkbox" checked={onlyOwner} onChange={event => setOnlyOwner(event.target.checked)} /> Owner only</label>
          {photo && <div><img className="postcard" src={photo} alt="Your postcard preview" />
            <button type="button" onClick={() => setPhoto('')}>Remove photo</button></div>}
          <button disabled={busy}>Send letter</button>
        </form>}
      </dialog>
    </> : <a className="primary" href="/auth/start">Sign in with Balagan</a>}
    <p role="status">{notice}</p>
  </main>;
}
