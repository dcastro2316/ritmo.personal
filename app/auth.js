// Sign-in and sign-up helpers: show or hide the password and check that both new-password fields match.
for (const toggle of document.querySelectorAll('[data-reveal]')) {
  toggle.addEventListener('click', () => {
    const show = toggle.getAttribute('aria-pressed') !== 'true';
    for (const input of toggle.form.querySelectorAll('input[name="password"], input[name="confirmation"]')) {
      input.type = show ? 'text' : 'password';
    }
    toggle.setAttribute('aria-pressed', String(show));
    toggle.textContent = show ? 'Ocultar senha' : 'Mostrar senha';
  });
}

for (const confirmation of document.querySelectorAll('input[name="confirmation"]')) {
  const password = confirmation.form.elements.password;
  const check = () => confirmation.setCustomValidity(
    confirmation.value && confirmation.value !== password.value ? 'Repita a mesma senha.' : '');
  confirmation.addEventListener('input', check);
  password.addEventListener('input', check);
}
