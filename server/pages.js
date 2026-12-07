import { RESET_MINUTES } from './recovery.js';

export const escapeHtml = input => String(input ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

function shell(title, content) {
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="theme-color" content="#141612">
<meta name="description" content="Treinos para fazer em casa e ideias de refeições que se ajustam à sua rotina.">
<link rel="icon" href="/icon-192.png">
<title>${title} · Ritmo Personal</title>
<style>
:root{color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;background:#141612;color:#f5f6f0;font-family:system-ui,sans-serif}
main{max-width:64rem;min-height:100svh;margin:auto;padding:clamp(1.1rem,5vw,4rem);display:grid;align-items:center}
section{padding:clamp(1.3rem,5vw,3.5rem);border-radius:1.3rem;border:1px solid #42483d;background:linear-gradient(90deg,#141612 7%,#141612f5 45%,#14161291),url('/hero.webp') center/cover}
.brand{font-size:1.5rem;letter-spacing:-.075em}
.brand span{color:#caff69}
h1{font-size:clamp(1.9rem,6vw,4.1rem);line-height:1.05;letter-spacing:-.055em;margin:1.35rem 0 .9rem;max-width:14ch}
p{max-width:44ch;line-height:1.55;color:#d3d9cb}
form{max-width:24rem;display:grid;gap:.9rem;margin:1.2rem 0}
label{display:grid;gap:.36rem;font-weight:600}
input{border:1px solid #708064;background:#1d201a;color:#f5f6f0;border-radius:.55rem;padding:.7rem;font:inherit}
input:user-invalid{border-color:#ff8a7a}
.secondary-button{background:#283324;color:#e9f4df;border:1px solid #65755c}
.invite-result{max-width:34rem}.invite-result input{width:100%;box-sizing:border-box}
.invite-result button{margin-top:.7rem}
.button-row{display:flex;flex-wrap:wrap;gap:.6rem}
button:disabled{opacity:.55;cursor:not-allowed}
button{justify-self:start;min-height:2.85rem;padding:.65rem 1rem;background:#caff69;color:#17210e;border:0;border-radius:.6rem;font:inherit;font-weight:750;cursor:pointer}
:focus-visible{outline:.15rem solid #caff69;outline-offset:.2rem}
a{color:#caff69}
.note{font-size:.9rem}
.error{color:#ffdacc}
.reveal{justify-self:start;min-height:2.75rem;background:transparent;color:#caff69;border:1px solid #65755c;font-weight:650}
</style></head>
<body><main><section aria-labelledby="title"><strong class="brand">ritmo<span>.</span> personal</strong>${content}</section></main></body>
</html>`;
}

function errorText(error) {
  return error ? '<p role="alert" class="error">' + escapeHtml(error) + '</p>' : '';
}

const passwordFields = (label = 'Senha') => `
<label>${label}<input name="password" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label>
<label>Repita a senha<input name="confirmation" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label>
<button type="button" class="reveal" data-reveal aria-pressed="false">Mostrar senha</button>`;
const authScript = '<script type="module" src="/auth.js"></script>';

export function loginPage(error = '', notice = '') {
  return shell('Entrar', `
<h1 id="title">Treino e alimentação no seu ritmo</h1>
<p>Entre para acessar o seu perfil, seus treinos e as ideias de refeições da semana.</p>
${errorText(error)}
${notice === 'senha' || notice === true ? '<p role="status">Senha atualizada. Entre com a nova senha.</p>' : ''}
${notice === 'conta' ? '<p role="status">Sua conta e os dados do perfil foram excluídos.</p>' : ''}
<form method="post" action="/entrar">
<label>E-mail<input name="email" type="email" autocomplete="username" maxlength="254" required></label>
<label>Senha<input name="password" type="password" autocomplete="current-password" maxlength="128" required></label>
<button type="button" class="reveal" data-reveal aria-pressed="false">Mostrar senha</button>
<button type="submit">Entrar</button>
</form>
<p><a href="/recuperar-senha">Esqueci minha senha</a></p>
<p class="note">O cadastro está disponível por convite. Para começar, abra o link que recebeu.</p>${authScript}`);
}


export function invitePage(token, email, error = '') {
  if (!token) return shell('Convite indisponível', `
<h1 id="title">Convite indisponível</h1>
<p>Esse convite venceu, já foi usado ou é inválido. Se precisar, solicite um novo link a quem convidou você.</p>
<a href="/">Voltar para entrar</a>`);
  return shell('Criar conta', `
<h1 id="title">Crie sua conta no Ritmo</h1>
${email ? '<p>Convite para <strong>' + escapeHtml(email) + '</strong>.</p>' : '<p>Este convite permite criar uma conta no Ritmo Personal.</p>'}
<p>Use uma senha exclusiva com pelo menos 12 caracteres.</p>
${errorText(error)}
<form method="post" action="/convite">
<input name="token" type="hidden" value="${escapeHtml(token)}">
${email ? '<input name="username" type="email" autocomplete="username" value="' + escapeHtml(email) + '" hidden readonly>'
    : '<label>E-mail<input name="email" type="email" autocomplete="username" maxlength="254" required></label>'}
${passwordFields()}
<button type="submit">Criar conta</button>
</form>
<a href="/">Já tenho conta</a>${authScript}`);
}

export function adminSetupPage(token, error = '') {
  if (!token) return shell('Link indisponível', '<h1 id="title">Link indisponível</h1><p>Esse link venceu, já foi usado ou é inválido.</p><a href="/">Voltar</a>');
  return shell('Configurar administrador', `
<h1 id="title">Crie sua conta de administrador</h1>
<p>Use esta conta para entrar no painel e gerar os convites dos participantes.</p>
${errorText(error)}
<form method="post" action="/admin/configurar">
<input name="token" type="hidden" value="${escapeHtml(token)}">
<label>E-mail<input name="email" type="email" autocomplete="username" maxlength="254" required></label>
${passwordFields()}
<button type="submit">Criar conta de administrador</button>
</form>${authScript}`);
}

export function adminPage({ link = '', error = '', sent = '', warning = '', mailEnabled = false } = {}) {
  const message = sent ? 'Convite enviado para ' + sent + '. O link vale por 72 horas.' : warning || error;
  return shell('Painel do administrador', `
<h1 id="title">Convites do Ritmo</h1>
<p>Cada link permite um cadastro e expira em 72 horas. Gere um por pessoa e compartilhe em uma conversa privada${mailEnabled ? ' ou envie por e-mail' : ''}.</p>
<form method="post" action="/admin/convites" id="invite-form">
<label>E-mail do convidado (opcional para gerar o link)<input name="email" type="email" maxlength="254" autocomplete="off"></label>
<div class="button-row">
<button type="submit">Gerar convite</button>
${mailEnabled ? '<button type="submit" class="secondary-button" name="send" value="1">Gerar e enviar por e-mail</button>'
  : '<button type="button" class="secondary-button" disabled aria-describedby="mail-off">Gerar e enviar por e-mail</button>'}
</div>
${mailEnabled ? '<p class="note">Para enviar por e-mail, preencha o endereço do convidado. Só essa pessoa poderá usar o convite.</p>'
  : '<p class="note" id="mail-off">O envio por e-mail precisa do SMTP configurado no servidor (veja o README). Por enquanto, gere o link e copie.</p>'}
</form>
<div class="invite-result" id="invite-result"${link ? '' : ' hidden'}>
<label>Link do convite<input id="invite-link" type="url" value="${escapeHtml(link)}" readonly></label>
<button type="button" class="secondary-button" id="copy-invite">Copiar link</button>
</div>
<p id="invite-status" role="status">${escapeHtml(message)}</p>
<p><a href="/#perfil">Voltar ao Ritmo</a></p>
<script type="module" src="/admin.js"></script>`);
}

export function recoveryPage({ emailEnabled = false, requested = false, error = '' } = {}) {
  return shell('Recuperar senha', `
<h1 id="title">Recuperar senha</h1>
${errorText(error)}
${requested ? '<p role="status">Se esse e-mail estiver cadastrado, enviaremos um link de recuperação. Verifique também a pasta de spam.</p>' :
  emailEnabled ? `<p>Informe o e-mail da sua conta para receber um link. Após o envio, o link vale por ${RESET_MINUTES} minutos.</p>
<form method="post" action="/recuperar-senha">
<label>E-mail<input name="email" type="email" autocomplete="email" maxlength="254" required></label>
<button type="submit">Pedir link de recuperação</button>
</form>` : `<p>Peça um link de recuperação a quem enviou seu convite. Informe o e-mail que você usou no cadastro. O link será de uso único e valerá por ${RESET_MINUTES} minutos.</p>`}
<a href="/">Voltar para entrar</a>`);
}

export function resetPage(token, error = '') {
  if (!token) return shell('Link indisponível', `
<h1 id="title">Link indisponível</h1>
<p>Esse link venceu, já foi usado ou é inválido.</p>
<a href="/recuperar-senha">Pedir outro link</a>`);
  return shell('Redefinir senha', `
<h1 id="title">Crie uma nova senha</h1>
<p>Use pelo menos 12 caracteres. Ao salvar, as sessões abertas serão encerradas.</p>
${errorText(error)}
<form method="post" action="/redefinir-senha">
<input name="token" type="hidden" value="${escapeHtml(token)}">
<label>Nova senha<input name="password" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label>
<label>Confirme a nova senha<input name="confirmation" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label>
<button type="button" class="reveal" data-reveal aria-pressed="false">Mostrar senha</button>
<button type="submit">Salvar nova senha</button>
</form>
<a href="/">Voltar para entrar</a>${authScript}`);
}
