type Hub = {BALAGAN: Fetcher};
export function gameAuth(request: Request, env: Hub, game: string): Promise<Response | null>;
export function gameUser(request: Request, env: Hub, game: string): Promise<{id:string;username:string} | null>;
