const form = document.querySelector('#invite-form');
const field = document.querySelector('#invite-link');
const result = document.querySelector('#invite-result');
const status = document.querySelector('#invite-status');

const buttons = [...form.querySelectorAll('button[type="submit"]')];
const email = form.querySelector('input[name="email"]');

form.addEventListener('submit', async event => {
  event.preventDefault();
  const sending = event.submitter?.name === 'send';
  if (sending && !email.value.trim()) {
    status.textContent = 'Informe o e-mail do convidado para enviar o convite.';
    email.focus();
    return;
  }
  const fields = new FormData(form);
  if (sending) fields.set('send', '1');
  buttons.forEach(button => { button.disabled = true; });
  result.hidden = true;
  field.value = '';
  status.textContent = '';
  try {
    const response = await fetch(form.action, {
      method: 'POST',
      body: new URLSearchParams(fields),
      headers: { Accept: 'application/json' },
    });
    const data = await response.json();
    if (!response.ok) {
      status.textContent = data.error;
      return;
    }
    field.value = data.link;
    result.hidden = false;
    if (data.sent) {
      status.textContent = 'Convite enviado para ' + data.sent + '. O link vale por 72 horas.';
      email.value = '';
      return;
    }
    field.focus();
    field.select();
    status.textContent = data.warning || 'Convite gerado. O link vale por 72 horas.';
  } catch {
    status.textContent = 'Não foi possível gerar o convite. Tente novamente.';
  } finally {
    buttons.forEach(button => { button.disabled = false; });
  }
});

document.querySelector('#copy-invite').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(field.value);
    status.textContent = 'Link copiado. Cole na conversa do WhatsApp.';
  } catch {
    field.focus();
    field.select();
    status.textContent = 'O link foi selecionado. Use o comando de copiar do seu aparelho.';
  }
});
