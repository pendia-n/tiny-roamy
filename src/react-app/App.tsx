import { useEffect, useRef, useState, type FormEvent } from "react";
import "./App.css";
import type { Task } from "../daily-tasks";
import { furniture, palettes, styles, defaultLook, type Furnishings, type Look } from "../furnishings";
import { startRoomMusic } from "./music";
import { RoomScene } from "./RoomScene";

type Room = { owner: string; name: string; seed: number; layout_version: number; furnishings?: Furnishings };
type Letter = { id: number; author: string; body: string; private: number; photo: number };
type Journal = { day:string; total:number; task:Task|null; completed:number; step:number; reward:number };
const actions: Record<string,string> = {
  fold:'Fold a garment',sort:'Match socks',slice:'Cut a slice',polish:'Polish a section',
  stir:'Stir the pot',wipe:'Wipe a section',smooth:'Smooth the quilt',fluff:'Fluff a pillow',
  stack:'Stack a cushion',dust:'Dust a cushion',pin:'Pin a decoration',paint:'Paint a stroke',
};
type RoomResult = { room: Room | null; viewer: string };

type Customization = RoomResult & { owned:{slot:string;style:number}[];look?:Look };
const ownsStyle=(owned:Customization["owned"],slot:string,style:number)=>owned.some(item=>item.slot===slot&&item.style===style);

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
  const [custom,setCustom]=useState<Customization>();
  const [look,setLook]=useState<Look>(defaultLook);
  const [slot,setSlot]=useState<(typeof furniture)[number]["id"]>("sofa");
  const [style,setStyle]=useState(0);
  const [music,setMusic]=useState(false);
  const stopMusic=useRef<(()=>void)|null>(null);
  const stylesPanel=useRef<HTMLDialogElement>(null);
  const [journal,setJournal]=useState<Journal>();
  const [station,setStation]=useState('');
  const [photo, setPhoto] = useState('');
  const [text, setText] = useState('');
  const [onlyOwner, setOnlyOwner] = useState(false);
  const board = useRef<HTMLDialogElement>(null);
  const room = place?.room;
  const selectedItem=furniture.find(item=>item.id===slot)!;
  const alreadyOwned=ownsStyle(custom?.owned??[],slot,style);
  const guest = Boolean(room && room.owner !== place?.viewer);

  useEffect(() => {
    let live = true;
    api<RoomResult>('join').then(result => {
      if (live) { setPlace(result); setHome(result); }
      return Promise.all([api<Journal>('chores'),api<Customization>('styles')]);
    }).then(([nextJournal,data])=>{if(live){setJournal(nextJournal);setCustom(data);setLook(data.look??defaultLook);}}).catch(error => { if (live) setNotice(error.message); });
    return () => { live = false; };
  }, []);

  useEffect(()=>()=>stopMusic.current?.(),[]);
  function toggleMusic(){
    if(stopMusic.current){stopMusic.current();stopMusic.current=null;setMusic(false);return;}
    try {stopMusic.current=startRoomMusic();setMusic(true);}
    catch {setNotice('Music is unavailable on this device.');}
  }

  async function customize(route:string, body:unknown){
    if(busy)return;
    setBusy(true);
    try {
      const updated=await api<Customization>(route,undefined,body);
      setCustom(updated);setHome(updated);
      if(!guest)setPlace(updated);
      setLook(updated.look??defaultLook);
      setNotice(route==='avatar'?'Avatar saved.':'Room style saved.');
    } catch (error) {setNotice((error as Error).message);}
    finally {setBusy(false);}
  }

  async function work() {
    if (!journal?.task || guest || journal.task.station !== station || busy) return;
    setBusy(true);
    try {
      const next=await api<Journal>('chore', undefined, {task:journal.task.id,step:journal.step,day:journal.day});
      setJournal(next);
      setNotice(next.step===journal.step && next.completed===journal.completed?'Wait a moment before the next step.':next.completed>journal.completed?'Chore complete.':actions[journal.task.action]+' · '+next.step+' of '+journal.task.steps);
    } catch (error) { setNotice((error as Error).message); }
    finally { setBusy(false); }
  }

  async function visit() {
    setBusy(true);
    try {
      const result = await api<RoomResult>('visit', room?.owner);
      if (result.room) { board.current?.close(); setPlace(result); setStation(''); setPhoto(''); setNotice(''); }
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
    <header><a href="https://balagan.live/">← Back to Balagan</a><h1><img src="/tiny-64ba2c5d7962.svg" width="48" height="48" alt="" />Tiny Roamy</h1></header>
    {room ? <>
      <h2>{guest ? room.name + '’s room' : 'Your room'}</h2>
      <nav aria-label="Room actions">
        <button disabled={busy} onClick={visit}>Visit another room</button>
        {guest && <button onClick={() => { board.current?.close(); setPlace(home); setStation(''); setPhoto(''); setNotice(''); }}>Go home</button>}
        <button disabled={busy} onClick={showBoard}>Open letter board</button>
        {!guest&&<button disabled={busy} onClick={()=>{setNotice('');stylesPanel.current?.showModal();}}>Furnish your room</button>}
        <button onClick={toggleMusic} aria-pressed={music}>{music?'Mute music':'Play music'}</button>
      </nav>
      <RoomScene key={room.owner} seed={room.seed} furnishings={room.furnishings} lookStyle={look} onBoard={showBoard} targetStation={journal?.task?.station} onStation={setStation}
        chore={!guest && journal?.task && journal.task.station === station ? {label:actions[journal.task.action],action:journal.task.action,item:journal.task.item,step:journal.step,run:work,busy} : undefined}
        onPostcard={guest ? image => {setPhoto(image);void showBoard();} : undefined} />
      {!guest && journal && <section className="journal" aria-label="Daily chores">
        <h2>Daily chores</h2>
        <p>{journal.completed} of {journal.total} done · Finish the list to earn 15 Balagan tokens.</p>
        <progress value={journal.completed} max={journal.total} aria-label="Daily chores completed" />
        {journal.task ? <>
          <h3>{journal.task.label}</h3>
          <p>{station===journal.task.station ? "Ready at" : "Move closer to"} the {journal.task.station.toLowerCase()} · {journal.step} of {journal.task.steps} steps</p>
          {!['slice','polish'].includes(journal.task.action)&&<button onClick={work} disabled={busy || journal.task.station !== station}>{actions[journal.task.action]}</button>}
        </> : <p role="status">{journal.reward===2?'15 tokens added to your Balagan wallet.':'All done. Your wallet credit is pending.'}</p>}
        <button disabled={busy} onClick={()=>api<Journal>('chores').then(setJournal).catch(error=>setNotice(error.message))}>Refresh chores</button>
      </section>}
      <dialog ref={stylesPanel} aria-labelledby="style-caption">
        <button className="close" onClick={()=>stylesPanel.current?.close()}>Close</button>
        <h2 id="style-caption">Furnish your room</h2>
        <p>Room Shop</p>
        <div className="store-grid" aria-label="Shop catalog">
          {furniture.map(item=><button type="button" className="store-item" key={item.id} aria-pressed={slot===item.id}
            onClick={()=>{setSlot(item.id);setStyle(0);setNotice('');}}>
            <span className={'store-art store-'+item.id} aria-hidden="true"><i /></span>
            <strong>{item.name}</strong><small>{item.cost} tokens</small>
          </button>)}
        </div>
        <section className="store-detail" aria-label="Customize the item before buying">
          <h3>{selectedItem.name}</h3>
          <fieldset><legend>Shape</legend>
            {styles.map((shape,i)=><button type="button" key={shape} aria-pressed={Math.floor(style/6)===i}
              onClick={()=>setStyle(i*6+style%6)}>{shape}</button>)}
          </fieldset>
          <fieldset><legend>Color · {palettes[style%6].name}</legend>
            {palettes.map((palette,i)=><button type="button" className="swatch" key={palette.name}
              style={{background:'#'+palette.color.toString(16).padStart(6,'0')}} aria-label={palette.name}
              aria-pressed={style%6===i} onClick={()=>setStyle(Math.floor(style/6)*6+i)} />)}
          </fieldset>
          <p>Each purchase keeps the shape and color you choose. Changing either creates a separate item.</p>
          <button disabled={busy||room.furnishings?.[slot]===style} onClick={()=>void customize('furnish',{slot,style})}>
            {room.furnishings?.[slot]===style?'Equipped':alreadyOwned?'Equip owned item':'Buy for '+selectedItem.cost+' tokens'}
          </button>
          <button disabled={busy||(room.furnishings?.[slot]??-1)<0} onClick={()=>void customize('furnish',{slot,style:-1})}>Equip original</button>
        </section>
        <h3>Your avatar</h3>
        <p>Change your look for free.</p>
        <div className="look-options">
        {([[ 'skin','Skin',4 ],[ 'clothes','Outfit',6 ],[ 'hair','Hair',4 ],[ 'hat','Hat',3 ]] as const).map(([field,label,count])=>
          <label key={field}>{label} <select value={look[field]} onChange={event=>setLook({...look,[field]:Number(event.target.value)})}>
            {Array.from({length:count},(_,i)=><option key={i} value={i}>{field==='hat'?['None','Straw','Knit'][i]:label+' '+(i+1)}</option>)}
          </select></label>)}
        </div>
        <button disabled={busy} onClick={()=>void customize('avatar',{look})}>Save avatar</button>
        <p role="status">{notice}</p>
      </dialog>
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
    </> : <section className="room-intro">
      <div><h2>A small person in a very big room.</h2>
      <p>Explore your own room from floor level, finish daily chores, and use Balagan tokens to furnish it. Visit other rooms and leave a note for the owner.</p>
      <a className="primary" href="/auth/start">Open your room with Balagan</a></div>
      <img src="https://balagan.live/arcade/tiny-roamy.jpg" alt="A tiny player exploring an oversized furnished room" />
    </section>}
    <p role="status">{notice}</p>
  </main>;
}
