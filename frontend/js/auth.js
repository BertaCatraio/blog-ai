/* ---------------------------------------------------------------
   Autenticação nas páginas públicas: botões do cabeçalho,
   diálogos de login e cadastro, e saída da sessão.
   Depende de api.js (objecto Blog).
---------------------------------------------------------------- */
const Auth = (() => {
    'use strict';
  
    const $ = (selector) => document.querySelector(selector);
  
    const guestActions = $('#guest-actions');
    const userActions = $('#user-actions');
    const heroActions = $('#hero-actions'); // só existe na página inicial
    const adminLink = $('#admin-link');
    const userName = $('#user-name');
  
    const listeners = [];
  
    function render() {
      const user = Blog.getUser();
      const logged = Boolean(user);
  
      guestActions.hidden = logged;
      userActions.hidden = !logged;
      if (heroActions) heroActions.hidden = logged;
      adminLink.hidden = !(logged && user.role === 'admin');
      userName.textContent = logged ? user.name : '';
    }
  
    // Actualiza o cabeçalho e avisa quem estiver à escuta (ex.: a página da postagem)
    function refresh() {
      render();
      listeners.forEach((fn) => fn(Blog.getUser()));
    }
  
    function onChange(fn) {
      listeners.push(fn);
    }
  
    /* ---------------------------------------------------------------
       Diálogos
    ---------------------------------------------------------------- */
    function openDialog(id) {
      const dialog = document.getElementById(id);
      const error = dialog.querySelector('.form-error');
      if (error) error.textContent = '';
      if (!dialog.open) dialog.showModal();
    }
  
    document.addEventListener('click', (event) => {
      const target = event.target;
  
      // Clicar no fundo escurecido fecha o diálogo
      if (target instanceof HTMLDialogElement) {
        target.close();
        return;
      }
  
      const opener = target.closest('[data-open]');
      if (opener) {
        openDialog(opener.dataset.open);
        return;
      }
  
      const closer = target.closest('[data-close]');
      if (closer) {
        closer.closest('dialog').close();
        return;
      }
  
      const switcher = target.closest('[data-switch]');
      if (switcher) {
        switcher.closest('dialog').close();
        openDialog(switcher.dataset.switch);
      }
    });
  
    /* ---------------------------------------------------------------
       Formulários
    ---------------------------------------------------------------- */
    const normalizePhone = (value) => String(value).replace(/[\s-]/g, '');
  
    function handleAuthForm(form, path, buildBody, successMessage) {
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
  
        const errorBox = form.querySelector('.form-error');
        const button = form.querySelector('[type="submit"]');
        const label = button.textContent;
  
        errorBox.textContent = '';
        button.disabled = true;
        button.textContent = 'Aguarde…';
  
        try {
          const data = await Blog.api(path, {
            method: 'POST',
            body: buildBody(new FormData(form)),
          });
  
          Blog.setSession(data);
          form.reset();
          form.closest('dialog').close();
          refresh();
          Blog.showToast(successMessage(data.user));
        } catch (err) {
          errorBox.textContent = err.message;
        } finally {
          button.disabled = false;
          button.textContent = label;
        }
      });
    }
  
    handleAuthForm(
      $('#login-form'),
      '/auth/login',
      (fd) => ({
        phone: normalizePhone(fd.get('phone')),
        password: fd.get('password'),
      }),
      (user) => `Sessão iniciada. Olá, ${user.name.split(' ')[0]}.`
    );
  
    handleAuthForm(
      $('#register-form'),
      '/auth/register',
      (fd) => ({
        name: String(fd.get('name')).trim(),
        phone: normalizePhone(fd.get('phone')),
        password: fd.get('password'),
      }),
      (user) =>
        user.role === 'admin'
          ? 'Conta criada. É o administrador do blog.'
          : 'Conta criada. A sessão já está iniciada.'
    );
  
    $('#logout-btn').addEventListener('click', () => {
      Blog.clearSession();
      refresh();
      Blog.showToast('Sessão terminada.');
    });
  
    /* ---------------------------------------------------------------
       Arranque: mostra o estado guardado e confirma com o servidor
    ---------------------------------------------------------------- */
    render();
    Blog.refreshUser().then(refresh).catch(() => { /* servidor indisponível */ });
  
    return { refresh, onChange };
  })();