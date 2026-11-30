(() => {
    'use strict';
  
    const $ = (selector) => document.querySelector(selector);
  
    const statusBox = $('#admin-status');
    const denied = $('#admin-denied');
    const deniedText = $('#denied-text');
    const panel = $('#admin-panel');
    const list = $('#admin-list');
    const listStatus = $('#list-status');
    const loadMore = $('#admin-load-more');
    const userActions = $('#user-actions');
    const userName = $('#user-name');
  
    const postDialog = $('#post-dialog');
    const postForm = $('#post-form');
    const deleteDialog = $('#delete-dialog');
  
    const posts = new Map(); // id -> publicação
    let editingId = null;
    let deletingId = null;
    let currentPage = 0;
    let totalPages = 1;
    let loading = false;
  
    /* ---------------------------------------------------------------
       Acesso
    ---------------------------------------------------------------- */
    function deny(message) {
      statusBox.textContent = '';
      panel.hidden = true;
      userActions.hidden = true;
      deniedText.textContent = message;
      denied.hidden = false;
      [postDialog, deleteDialog].forEach((dialog) => dialog.open && dialog.close());
    }
  
    // Devolve true se o erro foi de sessão ou de permissão
    function handleAuthError(err) {
      if (err.status === 401) {
        Blog.clearSession();
        deny('A sessão expirou. Volte ao blog e entre como administrador.');
        return true;
      }
      if (err.status === 403) {
        deny('Esta página é reservada ao administrador do blog.');
        return true;
      }
      return false;
    }
  
    /* ---------------------------------------------------------------
       Lista de publicações
    ---------------------------------------------------------------- */
    function renderRow(post) {
      const item = Blog.el('li', 'admin-row');
      item.dataset.id = post._id;
  
      const main = Blog.el('div', 'admin-row-main');
      main.append(
        Blog.el('h2', 'admin-row-title', post.title),
        Blog.el('p', 'admin-row-meta', `Publicado a ${Blog.formatDate(post.createdAt)}`)
      );
  
      const actions = Blog.el('div', 'admin-row-actions');
  
      const edit = Blog.el('button', 'btn btn--outline btn--small', 'Editar');
      edit.type = 'button';
      edit.dataset.action = 'edit';
      edit.setAttribute('aria-label', `Editar: ${post.title}`);
  
      const remove = Blog.el('button', 'btn btn--outline btn--small', 'Eliminar');
      remove.type = 'button';
      remove.dataset.action = 'delete';
      remove.setAttribute('aria-label', `Eliminar: ${post.title}`);
  
      actions.append(edit, remove);
      item.append(main, actions);
      return item;
    }
  
    function updateEmpty() {
      listStatus.textContent = posts.size
        ? ''
        : 'Ainda não há publicações. Crie a primeira em “Nova publicação”.';
    }
  
    async function loadPosts() {
      if (loading) return;
      loading = true;
      loadMore.hidden = true;
      listStatus.textContent = currentPage === 0 ? 'A carregar publicações…' : '';
  
      try {
        const data = await Blog.api(`/posts?page=${currentPage + 1}&limit=20`);
        currentPage = data.page;
        totalPages = data.pages;
  
        data.posts.forEach((post) => {
          if (posts.has(post._id)) return; // evita duplicados
          posts.set(post._id, post);
          list.append(renderRow(post));
        });
  
        updateEmpty();
        loadMore.textContent = 'Ver mais publicações';
        loadMore.hidden = currentPage >= totalPages;
      } catch (err) {
        listStatus.textContent = err.message;
        loadMore.textContent = 'Tentar de novo';
        loadMore.hidden = false;
      } finally {
        loading = false;
      }
    }
  
    loadMore.addEventListener('click', loadPosts);
  
    list.addEventListener('click', (event) => {
      const button = event.target.closest('[data-action]');
      if (!button) return;
  
      const post = posts.get(button.closest('.admin-row').dataset.id);
      if (!post) return;
  
      if (button.dataset.action === 'edit') openPostDialog(post);
      else openDeleteDialog(post);
    });
  
    /* ---------------------------------------------------------------
       Criar e editar
    ---------------------------------------------------------------- */
    function openPostDialog(post) {
      editingId = post ? post._id : null;
  
      $('#post-dialog-title').textContent = post ? 'Editar publicação' : 'Nova publicação';
      postForm.querySelector('[type="submit"]').textContent = post ? 'Guardar alterações' : 'Publicar';
      postForm.querySelector('.form-error').textContent = '';
      postForm.elements.title.value = post ? post.title : '';
      postForm.elements.content.value = post ? post.content : '';
  
      postDialog.showModal();
    }
  
    $('#new-post-btn').addEventListener('click', () => openPostDialog(null));
  
    postForm.addEventListener('submit', async (event) => {
      event.preventDefault();
  
      const errorBox = postForm.querySelector('.form-error');
      const button = postForm.querySelector('[type="submit"]');
      const label = button.textContent;
      const wasEditing = Boolean(editingId);
  
      const body = {
        title: postForm.elements.title.value.trim(),
        content: postForm.elements.content.value.trim(),
      };
  
      errorBox.textContent = '';
      button.disabled = true;
      button.textContent = 'Aguarde…';
  
      try {
        if (wasEditing) {
          const updated = await Blog.api(`/posts/${editingId}`, { method: 'PUT', body });
          posts.set(updated._id, updated);
          list.querySelector(`[data-id="${updated._id}"]`)?.replaceWith(renderRow(updated));
        } else {
          const created = await Blog.api('/posts', { method: 'POST', body });
          posts.set(created._id, created);
          list.prepend(renderRow(created));
        }
  
        updateEmpty();
        postDialog.close();
        Blog.showToast(wasEditing ? 'Alterações guardadas.' : 'Publicado.');
      } catch (err) {
        if (!handleAuthError(err)) errorBox.textContent = err.message;
      } finally {
        button.disabled = false;
        button.textContent = label;
      }
    });
  
    /* ---------------------------------------------------------------
       Eliminar
    ---------------------------------------------------------------- */
    function openDeleteDialog(post) {
      deletingId = post._id;
      $('#delete-text').textContent =
        `“${post.title}” e os seus comentários serão eliminados. Esta acção não pode ser desfeita.`;
      deleteDialog.querySelector('.form-error').textContent = '';
      deleteDialog.showModal();
    }
  
    $('#confirm-delete').addEventListener('click', async (event) => {
      const button = event.currentTarget;
      const errorBox = deleteDialog.querySelector('.form-error');
  
      errorBox.textContent = '';
      button.disabled = true;
      button.textContent = 'Aguarde…';
  
      try {
        await Blog.api(`/posts/${deletingId}`, { method: 'DELETE' });
  
        posts.delete(deletingId);
        list.querySelector(`[data-id="${deletingId}"]`)?.remove();
        updateEmpty();
        deleteDialog.close();
        Blog.showToast('Publicação eliminada.');
      } catch (err) {
        if (!handleAuthError(err)) errorBox.textContent = err.message;
      } finally {
        button.disabled = false;
        button.textContent = 'Eliminar';
      }
    });
  
    /* ---------------------------------------------------------------
       Diálogos e sessão
    ---------------------------------------------------------------- */
    document.addEventListener('click', (event) => {
      const target = event.target;
  
      // Clicar no fundo fecha o diálogo, excepto o formulário (para não perder o texto)
      if (target instanceof HTMLDialogElement) {
        if (!target.hasAttribute('data-static')) target.close();
        return;
      }
  
      const closer = target.closest('[data-close]');
      if (closer) closer.closest('dialog').close();
    });
  
    $('#logout-btn').addEventListener('click', () => {
      Blog.clearSession();
      location.href = 'index.html';
    });
  
    /* ---------------------------------------------------------------
       Arranque
    ---------------------------------------------------------------- */
    async function init() {
      try {
        const user = await Blog.refreshUser();
  
        if (!user) {
          deny('Entre no blog como administrador para aceder a esta página.');
          return;
        }
        if (user.role !== 'admin') {
          deny('Esta página é reservada ao administrador do blog.');
          return;
        }
  
        statusBox.textContent = '';
        userName.textContent = user.name;
        userActions.hidden = false;
        panel.hidden = false;
        loadPosts();
      } catch (err) {
        statusBox.textContent = err.message;
      }
    }
  
    init();
  })();