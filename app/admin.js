const form = document.querySelector('#invite-form');
const field = document.querySelector('#invite-link');
const result = document.querySelector('#invite-result');
const status = document.querySelector('#invite-status');
const submit = form.querySelector('button[type="submit"]');

form.addEventListener('submit', async event => {
  event.preventDefault();
  submit.disabled = true;
  result.hidden = true;
  field.value = '';
  status.textContent = '';
  try {
    const response = await fetch(form.action, {
      method: 'POST',
      body: new URLSearchParams(new FormData(form)),
      headers: { Accept: 'application/json' },
    });
    const data = await response.json();
    if (!response.ok) {
      status.textContent = data.error;
      return;
    }
    field.value = data.link;
    result.hidden = false;
    field.focus();
    field.select();
    status.textContent = 'Convite gerado. O link vale por 72 horas.';
  } catch {
    status.textContent = 'Não foi possível gerar o convite. Tente novamente.';
  } finally {
    submit.disabled = false;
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
