/* ---------------------------------------------------------------
   Funções partilhadas pelas páginas do blog:
   sessão, pedidos à API e pequenos utilitários.
---------------------------------------------------------------- */
const Blog = (() => {
    'use strict';
  
    // Servido pelo Express (porta 3000) ou online: caminho relativo.
    // Aberto como ficheiro ou por outro servidor local: porta 3000 directa.
    const isLocalDev =
      location.protocol === 'file:' ||
      ['localhost', '127.0.0.1'].includes(location.hostname);
  
    const API =
      isLocalDev && location.port !== '3000'
        ? 'http://localhost:3000/api'
        : '/api';
  
    const TOKEN_KEY = 'blog_token';
    const USER_KEY = 'blog_user';
  
    const store = {
      get(key) {
        try { return localStorage.getItem(key); } catch { return null; }
      },
      set(key, value) {
        try { localStorage.setItem(key, value); } catch { /* ignora */ }
      },
      remove(key) {
        try { localStorage.removeItem(key); } catch { /* ignora */ }
      },
    };
  
    function parseUser(raw) {
      try { return raw ? JSON.parse(raw) : null; } catch { return null; }
    }
  
    let token = store.get(TOKEN_KEY);
    let user = parseUser(store.get(USER_KEY));
  
    async function api(path, { method = 'GET', body } = {}) {
      const headers = {};
      if (body) headers['Content-Type'] = 'application/json';
      if (token) headers.Authorization = `Bearer ${token}`;
  
      let res;
      try {
        res = await fetch(API + path, {
          method,
          headers,
          body: body ? JSON.stringify(body) : undefined,
        });
      } catch {
        throw new Error('Não foi possível contactar o servidor. Verifique se está a correr.');
      }
  
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const error = new Error(data.message || 'Ocorreu um erro. Tente novamente.');
        error.status = res.status;
        throw error;
      }
      return data;
    }
  
    function setSession(data) {
      token = data.token;
      user = data.user;
      store.set(TOKEN_KEY, token);
      store.set(USER_KEY, JSON.stringify(user));
    }
  
    function clearSession() {
      token = null;
      user = null;
      store.remove(TOKEN_KEY);
      store.remove(USER_KEY);
    }
  
    // Pede ao servidor o utilizador actual. Devolve null se não houver sessão válida.
    async function refreshUser() {
      if (!token) return null;
      try {
        const data = await api('/auth/me');
        user = data.user;
        store.set(USER_KEY, JSON.stringify(user));
      } catch (err) {
        if (err.status === 401) {
          clearSession();
          return null;
        }
        throw err;
      }
      return user;
    }
  
    // Cria elementos com texto seguro (sem innerHTML)
    function el(tag, className, text) {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    }
  
    function formatDate(iso) {
      return new Date(iso).toLocaleDateString(['pt-AO', 'pt-PT'], {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    }
  
    let toastTimer;
    function showToast(message) {
      const toast = document.getElementById('toast');
      if (!toast) return;
      toast.textContent = message;
      toast.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toast.hidden = true; }, 4500);
    }
  
    return {
      api,
      getUser: () => user,
      setSession,
      clearSession,
      refreshUser,
      el,
      formatDate,
      showToast,
    };
  })();