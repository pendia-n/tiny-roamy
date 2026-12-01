import { DurableObject } from "cloudflare:workers";
import { gameAuth, gameUser } from "./auth.mjs";

type Bindings = { BALAGAN: Fetcher; ROOMS: DurableObjectNamespace; ASSETS: Fetcher };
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
      CREATE TABLE IF NOT EXISTS postcards (
        letter INTEGER PRIMARY KEY REFERENCES letters(id) ON DELETE CASCADE,
        jpeg BLOB NOT NULL
      );
    `);
  }

  async fetch(request: Request): Promise<Response> {
    const { user, route, room, letter, photoId } = await request.json<{
      user: Person; route: string; room?: string; letter?: { body?: string; private?: boolean; photo?: string }; photoId?: number;
    }>();
    const sql = this.ctx.storage.sql;
    if (route === "join") {
      const seed = crypto.getRandomValues(new Uint32Array(1))[0]!;
      sql.exec(`INSERT INTO rooms VALUES (?,?,?,1)
        ON CONFLICT(owner) DO UPDATE SET name=excluded.name`, user.id, user.username, seed);
      return json({ room: sql.exec("SELECT * FROM rooms WHERE owner=?", user.id).one(), viewer: user.id });
    }
    if (route === "visit") {
      const result = sql.exec("SELECT * FROM rooms WHERE owner <> ? AND owner <> ? ORDER BY RANDOM() LIMIT 1", user.id, room ?? "").toArray();
      return json({ room: result[0] ?? null, viewer: user.id });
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
    const send = route === "send";
    if (!["join", "visit", "letters", "send", "photo"].includes(route)) return json({ error: "Unknown route." }, 404);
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
      body: JSON.stringify({ user, route, room: url.searchParams.get("room"), letter, photoId: Number(url.searchParams.get("id")) }),
    });
  },
};
