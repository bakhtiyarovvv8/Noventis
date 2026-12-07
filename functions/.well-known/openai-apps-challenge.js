// Подтверждение домена для OpenAI: отдаёт строку, которую показывает кабинет при подаче плагина.
// Строку задать в Cloudflare → проект → Settings → Variables: OPENAI_APPS_CHALLENGE. Пока её нет — 404.
export const onRequestGet = ({ env }) => {
  const token = String(env.OPENAI_APPS_CHALLENGE || '').trim();
  return token
    ? new Response(token, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } })
    : new Response('Not found', { status: 404 });
};
