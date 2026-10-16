import shell from './shell.html?raw';
import { getChatGPTUser, chatGPTSignInPath } from './chatgpt-auth';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  const url = new URL(request.url);
  const user = await getChatGPTUser();
  if (!user) return Response.redirect(new URL(chatGPTSignInPath(url.pathname + url.search), url.origin), 302);
  return new Response(shell, {headers: {'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
}
