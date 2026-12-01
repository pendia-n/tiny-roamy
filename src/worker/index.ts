import { DurableObject } from "cloudflare:workers";
import { furniture, type Look } from "../furnishings";
import { dailyTasks, legacyDailyTasks, villageDay } from "../daily-tasks";
import { gameAuth, gameUser } from "./auth.mjs";

type Bindings = { BALAGAN: Fetcher; BALAGAN_WALLET: Fetcher; ROOMS: DurableObjectNamespace; ASSETS: Fetcher };
type Person = { id: string; username: string };
const json = (value: unknown, status = 200) =>
  Response.json(value, { status, headers: { "Cache-Control": "private, no-store" } });

export class RoomDirectory extends DurableObject<Bindings> {
  constructor(ctx: DurableObjectState, env: Bindings) {
    super(ctx, env);
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS rooms (
        owner TEXT PRIMARY KEY, name TEXT NOT NULL, seed INTEGER NOT NULL, layout_version INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS letters (
        id INTEGER PRIMARY KEY AUTOINCREMENT, room TEXT NOT NULL REFERENCES rooms(owner),
        author TEXT NOT NULL, body TEXT NOT NULL, private INTEGER NOT NULL, created INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS letters_room_order ON letters(room,id);
      CREATE TABLE IF NOT EXISTS daily_chores (
        owner TEXT NOT NULL, day TEXT NOT NULL, completed INTEGER NOT NULL DEFAULT 0,
        step INTEGER NOT NULL DEFAULT 0, touched INTEGER NOT NULL DEFAULT 0,
        reward INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(owner, day)
      );
      CREATE TABLE IF NOT EXISTS furniture_owned (
        owner TEXT NOT NULL, slot TEXT NOT NULL, style INTEGER NOT NULL,
        purchase TEXT NOT NULL, paid INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(owner,slot,style)
      );
      CREATE TABLE IF NOT EXISTS furniture_equipped (
        owner TEXT NOT NULL, slot TEXT NOT NULL, style INTEGER NOT NULL, PRIMARY KEY(owner,slot)
      );
      CREATE TABLE IF NOT EXISTS avatar (
        owner TEXT PRIMARY KEY, skin INTEGER NOT NULL, clothes INTEGER NOT NULL,
        hair INTEGER NOT NULL, hat INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS postcards (
        letter INTEGER PRIMARY KEY REFERENCES letters(id) ON DELETE CASCADE,
        jpeg BLOB NOT NULL
      );
    `);
  }

  async chores(user: Person, move?: { task?: string; step?: number; day?: string }) {
    const sql = this.ctx.storage.sql;
    const room = sql.exec<{ seed: number }>("SELECT seed FROM rooms WHERE owner=?", user.id).toArray()[0];
    if (!room) return json({ error: "Open your room first." }, 404);
    const now = Date.now();
    const day = villageDay(now);
    sql.exec("CREATE TABLE IF NOT EXISTS chore_catalog_days(owner TEXT NOT NULL,day TEXT NOT NULL,PRIMARY KEY(owner,day))");
    sql.exec("CREATE TABLE IF NOT EXISTS chore_preset_days(owner TEXT NOT NULL,day TEXT NOT NULL,PRIMARY KEY(owner,day))");
    let tasks = legacyDailyTasks(room.seed, day);
    const state = this.ctx.storage.transactionSync(() => {
      const inserted=sql.exec("INSERT OR IGNORE INTO daily_chores(owner,day) VALUES(?,?)",user.id,day);
      if(inserted.rowsWritten){
        sql.exec("INSERT INTO chore_catalog_days VALUES(?,?)",user.id,day);
        sql.exec("INSERT INTO chore_preset_days VALUES(?,?)",user.id,day);
      }
      if(sql.exec("SELECT 1 FROM chore_catalog_days WHERE owner=? AND day=?",user.id,day).toArray().length)tasks=dailyTasks(room.seed,day, Boolean(sql.exec("SELECT 1 FROM chore_preset_days WHERE owner=? AND day=?",user.id,day).toArray().length));
      const row = sql.exec<{ completed: number; step: number; touched: number; reward: number }>(
        "SELECT completed,step,touched,reward FROM daily_chores WHERE owner=? AND day=?", user.id, day
      ).one();
      const task = tasks[row.completed];
      if (move?.day === day && task && move.task === task.id && move.step === row.step && now-row.touched >= 500) {
        row.step++;
        if (row.step === task.steps) {
          row.completed++;
          row.step = 0;
          if (row.completed === tasks.length) row.reward = 1;
        }
        sql.exec("UPDATE daily_chores SET completed=?,step=?,touched=?,reward=? WHERE owner=? AND day=?",
          row.completed, row.step, now, row.reward, user.id, day);
      }
      return row;
    });
    const pending = sql.exec<{ day: string }>("SELECT day FROM daily_chores WHERE owner=? AND reward=1 ORDER BY day LIMIT 3", user.id).toArray();
    for (const item of pending) {
      const grant = await this.env.BALAGAN_WALLET.fetch("https://wallet.internal/roamy-reward", {
        method: "POST", body: JSON.stringify({ userId: user.id, game: "tiny-roamy", day: item.day }),
      }).catch(() => null);
      if (grant?.ok) {
        sql.exec("UPDATE daily_chores SET reward=2 WHERE owner=? AND day=?", user.id, item.day);
        if (item.day === day) state.reward = 2;
      }
    }
    return json({ day, total:tasks.length, task:tasks[state.completed] ?? null, completed:state.completed, step:state.step, reward:state.reward });
  }

  async openRoom(owner:Person) {
    const sql=this.ctx.storage.sql;
    const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("tiny-roamy/layout/v1/"+owner.id));
    const seed=new DataView(digest).getUint32(0);
    sql.exec(`INSERT INTO rooms VALUES(?,?,?,1)
      ON CONFLICT(owner) DO UPDATE SET name=excluded.name`,owner.id,owner.username,seed);
    return this.decorated(sql.exec<{owner:string;seed:number;name:string;layout_version:number}>(
      "SELECT * FROM rooms WHERE owner=?",owner.id
    ).one());
  }

  decorated(room: {owner: string; seed: number; name: string; layout_version: number}) {
    const sql = this.ctx.storage.sql;
    const equipped = sql.exec<{slot:string;style:number}>("SELECT slot,style FROM furniture_equipped WHERE owner=?", room.owner).toArray();
    return {...room, furnishings:Object.fromEntries(equipped.map(item=>[item.slot,item.style]))};
  }

  async customize(user:Person, route:string, input?: {slot?:string;style?:number;look?:Look}) {
    const sql=this.ctx.storage.sql;
    const room=sql.exec<{owner:string;seed:number;name:string;layout_version:number}>("SELECT * FROM rooms WHERE owner=?",user.id).toArray()[0];
    if(!room)return json({error:"Open your room first."},404);
    if(route==="furnish"){
      const item=furniture.find(option=>option.id===input?.slot);
      const style=input?.style;
      if(!item||typeof style!=="number"||!Number.isInteger(style)||style< -1||style>=12)return json({error:"Unknown furniture style."},400);
      if(style>=0){
        sql.exec("INSERT OR IGNORE INTO furniture_owned(owner,slot,style,purchase) VALUES(?,?,?,?)",user.id,item.id,style,crypto.randomUUID());
        const order=sql.exec<{purchase:string;paid:number}>("SELECT purchase,paid FROM furniture_owned WHERE owner=? AND slot=? AND style=?",user.id,item.id,style).one();
        if(!order.paid){
          const charge=await this.env.BALAGAN_WALLET.fetch("https://wallet.internal/roamy-furniture",{
            method:"POST",body:JSON.stringify({userId:user.id,game:"tiny-roamy",runId:order.purchase,slot:item.id}),
          }).catch(()=>null);
          if(!charge?.ok)return json({error:charge?.status===402?"You need "+item.cost+" Balagan tokens.":"The wallet could not confirm the purchase. Try again."},charge?.status===402?402:503);
          sql.exec("UPDATE furniture_owned SET paid=1 WHERE owner=? AND slot=? AND style=?",user.id,item.id,style);
        }
      }
      sql.exec(`INSERT INTO furniture_equipped(owner,slot,style) VALUES(?,?,?)
        ON CONFLICT(owner,slot) DO UPDATE SET style=excluded.style`,user.id,item.id,style);
    }
    if(route==="avatar"){
      const look=input?.look;
      if(!look||!([look.skin,look.clothes,look.hair,look.hat].every((v,i)=>Number.isInteger(v)&&v>=0&&v<([4,6,4,3][i]??0))))return json({error:"Unknown avatar style."},400);
      sql.exec(`INSERT INTO avatar VALUES(?,?,?,?,?)
        ON CONFLICT(owner) DO UPDATE SET skin=excluded.skin,clothes=excluded.clothes,hair=excluded.hair,hat=excluded.hat`,
        user.id,look.skin,look.clothes,look.hair,look.hat);
    }
    return json({
      room:this.decorated(room),viewer:user.id,
      owned:sql.exec("SELECT slot,style FROM furniture_owned WHERE owner=? AND paid=1",user.id).toArray(),
      look:sql.exec("SELECT skin,clothes,hair,hat FROM avatar WHERE owner=?",user.id).toArray()[0],
    });
  }

  async fetch(request: Request): Promise<Response> {
    const { user, route, room, letter, photoId, move, customization } = await request.json<{
      user: Person; route: string; room?: string; letter?: { body?: string; private?: boolean; photo?: string }; photoId?: number; move?: { task?: string; step?: number; day?: string }; customization?: {slot?:string;style?:number;look?:Look};
    }>();
    const sql = this.ctx.storage.sql;
    if (route === "chores" || route === "chore") return this.chores(user, move);
    if (["styles","furnish","avatar"].includes(route)) return this.customize(user,route,customization);
    if (route === "join") return json({room:await this.openRoom(user),viewer:user.id});
    if (route === "visit") {
      const result = await this.env.BALAGAN_WALLET.fetch("https://wallet.internal/roamy-neighbor", {
        method:"POST",body:JSON.stringify({game:"tiny-roamy",userId:user.id,current:room}),
      }).catch(()=>null);
      if(result?.ok){
        const {neighbor}=await result.json<{neighbor:Person|null}>();
        return json({room:neighbor?await this.openRoom(neighbor):null,viewer:user.id});
      }
      const cached=sql.exec<{owner:string;seed:number;name:string;layout_version:number}>(
        "SELECT * FROM rooms WHERE owner <> ? AND owner <> ? ORDER BY RANDOM() LIMIT 1",user.id,room??""
      ).toArray()[0];
      return json({room:cached?this.decorated(cached):null,viewer:user.id});
    }
    if (typeof room !== "string" || !sql.exec("SELECT 1 FROM rooms WHERE owner=?", room).toArray().length) {
      return json({ error: "Room unavailable." }, 404);
    }
    if (route === "photo") {
      const match = sql.exec<{ jpeg: ArrayBuffer }>(`SELECT p.jpeg FROM postcards p JOIN letters l ON l.id=p.letter
        WHERE l.room=? AND l.id=? AND (l.private=0 OR l.room=?)`, room, photoId ?? 0, user.id).toArray()[0];
      return match ? new Response(match.jpeg, { headers: {
        "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store",
      } }) : json({ error: "Postcard unavailable." }, 404);
    }
    if (route === "send") {
      const body = typeof letter?.body === "string" ? letter.body.trim() : "";
      if (!body || [...body].length > 300 || typeof letter?.private !== "boolean" || room === user.id) {
        return json({ error: "Write a letter of up to 300 characters while visiting another room." }, 400);
      }
      let photo: Uint8Array<ArrayBuffer> | undefined;
      if (letter.photo !== undefined) {
        try {
          if (typeof letter.photo !== "string" || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(letter.photo)) throw new Error();
          photo = Uint8Array.from(atob(letter.photo.slice(23)), value => value.charCodeAt(0));
          if (photo.byteLength > 120_000 || photo[0] !== 255 || photo[1] !== 216 || photo.at(-2) !== 255 || photo.at(-1) !== 217) throw new Error();
        } catch { return json({ error: "The postcard snapshot is invalid." }, 400); }
      }
      this.ctx.storage.transactionSync(() => {
        const { id } = sql.exec<{ id: number }>("INSERT INTO letters(room, author, body, private, created) VALUES(?,?,?,?,?) RETURNING id",
          room, user.username, body, Number(letter.private), Date.now()).one();
        if (photo) sql.exec("INSERT INTO postcards(letter,jpeg) VALUES(?,?)", id, photo.buffer);
        sql.exec("DELETE FROM postcards WHERE letter IN (SELECT id FROM letters WHERE room=? AND id NOT IN (SELECT id FROM letters WHERE room=? ORDER BY id DESC LIMIT 50))", room, room);
        sql.exec("DELETE FROM letters WHERE room=? AND id NOT IN (SELECT id FROM letters WHERE room=? ORDER BY id DESC LIMIT 50)", room, room);
      });
    }
    return json({ letters: sql.exec(
      "SELECT id, author, body, private, created, EXISTS(SELECT 1 FROM postcards WHERE letter=id) AS photo FROM letters WHERE room=? AND (private=0 OR room=?) ORDER BY id",
      room, user.id
    ).toArray() });
  }
}

export default {
  async fetch(request: Request, env: Bindings): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/auth/")) return await gameAuth(request, env, "tiny-roamy") ?? json({ error: "Unknown route." }, 404);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    const route = url.pathname.slice(5);
    const send = route === "send" || route === "chore" || route === "furnish" || route === "avatar";
    if (!["join", "visit", "letters", "send", "photo", "chores", "chore", "styles", "furnish", "avatar"].includes(route)) return json({ error: "Unknown route." }, 404);
    if (request.method !== (send ? "POST" : "GET")) return json({ error: "Method not allowed." }, 405);
    if (send && request.headers.get("Origin") !== url.origin) return json({ error: "Invalid origin." }, 403);
    const user = await gameUser(request, env, "tiny-roamy");
    if (!user) return json({ error: "Sign in with Balagan." }, 401);
    let letter;
    if (send) {
      const input = await request.text();
      if (input.length > 164_096) return json({ error: "Letter too large." }, 413);
      try { letter = JSON.parse(input); } catch { return json({ error: "Invalid letter." }, 400); }
    }
    return env.ROOMS.get(env.ROOMS.idFromName("directory")).fetch("https://rooms.internal/", {
      method: "POST",
      body: JSON.stringify({ user, route, room: url.searchParams.get("room"), letter, move: route === "chore" ? letter : undefined, customization: route === "furnish" || route === "avatar" ? letter : undefined, photoId: Number(url.searchParams.get("id")) }),
    });
  },
};
