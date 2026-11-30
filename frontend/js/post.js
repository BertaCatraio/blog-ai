/* ---------------------------------------------------------------
   Página de uma postagem: texto completo e comentários.
   Depende de api.js (Blog) e auth.js (Auth).
---------------------------------------------------------------- */
(() => {
    'use strict';
  
    const $ = (selector) => document.querySelector(selector);
  
    const statusBox = $('#post-status');
    const missing = $('#post-missing');
    const missingText = $('#missing-text');
    const article = $('#post-article');
    const titleEl = $('#article-title');
    const metaEl = $('#article-meta');
    const bodyEl = $('#article-body');
  
    const commentGuest = $('#comment-guest');
    const commentFormWrap = $('#comment-form-wrap');
    const commentForm = $('#comment-form');
    const commentList = $('#comment-list');
    const commentsStatus = $('#comments-status');
    const commentsCount = $('#comments-count');
    const deleteDialog = $('#delete-comment-dialog');
  
    const postId = new URLSearchParams(location.search).get('id');
  
    let comments = [];
    let deletingId = null;
  
    function formatDateTime(iso) {
      return new Date(iso).toLocaleString(['pt-AO', 'pt-PT'], {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
  
    // A sessão acabou (token expirado): limpa e actualiza o cabeçalho
    function sessionExpired(message) {
      Blog.clearSession();
      Auth.refresh();
      Blog.showToast(message);
    }
  
    /* ---------------------------------------------------------------
       Postagem
    ---------------------------------------------------------------- */
    function showMissing(message) {
      statusBox.textContent = '';
      missingText.textContent = message;
      missing.hidden = false;
    }
  
    function renderPost(post) {
      document.title = `${post.title} | Blog IA`;
      titleEl.textContent = post.title;
      metaEl.textContent = `Por ${post.author?.name ?? 'Administrador'}, ${Blog.formatDate(post.createdAt)}`;
  
      const paragraphs = String(post.content)
        .split(/\n{2,}/)
        .map((text) => text.trim())
        .filter(Boolean)
        .map((text) => Blog.el('p', '', text));
  
      bodyEl.replaceChildren(...paragraphs);
    }
  
    /* ---------------------------------------------------------------
       Comentários
    ---------------------------------------------------------------- */
    function renderCommentForm() {
      const logged = Boolean(Blog.getUser());
      commentGuest.hidden = logged;
      commentFormWrap.hidden = !logged;
    }
  
    function renderComment(comment) {
      const me = Blog.getUser();
      const authorName = comment.user?.name ?? 'Utilizador removido';
      const isOwner = Boolean(me && comment.user && comment.user._id === me._id);
      const canDelete = isOwner || Boolean(me && me.role === 'admin');
  
      const item = Blog.el('li', 'comment');
      item.dataset.id = comment._id;
  
      const head = Blog.el('div', 'comment-head');
      const date = Blog.el('time', 'comment-date', formatDateTime(comment.createdAt));
      date.dateTime = comment.createdAt;
      head.append(Blog.el('span', 'comment-author', authorName), date);
  
      if (new Date(comment.updatedAt) - new Date(comment.createdAt) > 1000) {
        head.append(Blog.el('span', 'comment-date', 'editado'));
      }
  
      item.append(head, Blog.el('p', 'comment-text', comment.text));
  
      if (isOwner || canDelete) {
        const actions = Blog.el('div', 'comment-actions');
  
        if (isOwner) {
          const edit = Blog.el('button', 'link-btn link-btn--quiet', 'Editar');
          edit.type = 'button';
          edit.dataset.action = 'edit';
          edit.setAttribute('aria-label', `Editar o comentário de ${authorName}`);
          actions.append(edit);
        }
  
        if (canDelete) {
          const remove = Blog.el('button', 'link-btn link-btn--quiet', 'Eliminar');
          remove.type = 'button';
          remove.dataset.action = 'delete';
          remove.setAttribute('aria-label', `Eliminar o comentário de ${authorName}`);
          actions.append(remove);
        }
  
        item.append(actions);
      }
  
      return item;
    }
  
    function renderComments() {
      commentList.replaceChildren(...comments.map(renderComment));
      commentsCount.textContent = comments.length;
      commentsCount.hidden = comments.length === 0;
      commentsStatus.textContent = comments.length ? '' : 'Ainda não há comentários.';
    }
  
    // Novo comentário
    commentForm.addEventListener('submit', async (event) => {
      event.preventDefault();
  
      const errorBox = commentForm.querySelector('.form-error');
      const button = commentForm.querySelector('[type="submit"]');
      const label = button.textContent;
      const text = commentForm.elements.text.value.trim();
  
      errorBox.textContent = '';
      if (!text) {
        errorBox.textContent = 'Escreva algo antes de comentar.';
        return;
      }
  
      button.disabled = true;
      button.textContent = 'Aguarde…';
  
      try {
        const created = await Blog.api(`/posts/${encodeURIComponent(postId)}/comments`, {
          method: 'POST',
          body: { text },
        });
  
        comments.push(created);
        renderComments();
        commentForm.reset();
        Blog.showToast('Comentado.');
      } catch (err) {
        if (err.status === 401) sessionExpired('A sessão expirou. Entre novamente para comentar.');
        else errorBox.textContent = err.message;
      } finally {
        button.disabled = false;
        button.textContent = label;
      }
    });
  
    // Editar e eliminar (botões de cada comentário)
    commentList.addEventListener('click', (event) => {
      const button = event.target.closest('[data-action]');
      if (!button) return;
  
      const item = button.closest('.comment');
      const comment = comments.find((c) => c._id === item.dataset.id);
      if (!comment) return;
  
      if (button.dataset.action === 'edit') startEdit(item, comment);
      else openDelete(comment);
    });
  
    function startEdit(item, comment) {
      const textEl = item.querySelector('.comment-text');
      const actions = item.querySelector('.comment-actions');
  
      const form = Blog.el('form', 'comment-edit');
  
      const field = Blog.el('div', 'field');
      const area = document.createElement('textarea');
      area.value = comment.text;
      area.required = true;
      area.maxLength = 1000;
      area.rows = 3;
      area.setAttribute('aria-label', 'Editar comentário');
      field.append(area);
  
      const errorBox = Blog.el('p', 'form-error');
      errorBox.setAttribute('role', 'alert');
  
      const save = Blog.el('button', 'btn btn--solid btn--small', 'Guardar alterações');
      save.type = 'submit';
      const cancel = Blog.el('button', 'btn btn--outline btn--small', 'Cancelar');
      cancel.type = 'button';
      const row = Blog.el('div', 'comment-edit-actions');
      row.append(save, cancel);
  
      form.append(field, errorBox, row);
      textEl.replaceWith(form);
      actions.hidden = true;
      area.focus();
  
      cancel.addEventListener('click', renderComments);
  
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
  
        const text = area.value.trim();
        if (!text) {
          errorBox.textContent = 'O comentário não pode estar vazio.';
          return;
        }
  
        errorBox.textContent = '';
        save.disabled = true;
        save.textContent = 'Aguarde…';
  
        try {
          const updated = await Blog.api(`/comments/${encodeURIComponent(comment._id)}`, {
            method: 'PUT',
            body: { text },
          });
  
          comments = comments.map((c) => (c._id === updated._id ? updated : c));
          renderComments();
          Blog.showToast('Alterações guardadas.');
        } catch (err) {
          if (err.status === 401) {
            sessionExpired('A sessão expirou. Entre novamente para editar.');
          } else {
            errorBox.textContent = err.message;
            save.disabled = false;
            save.textContent = 'Guardar alterações';
          }
        }
      });
    }
  
    function openDelete(comment) {
      deletingId = comment._id;
      deleteDialog.querySelector('.form-error').textContent = '';
      deleteDialog.showModal();
    }
  
    $('#confirm-delete-comment').addEventListener('click', async (event) => {
      const button = event.currentTarget;
      const errorBox = deleteDialog.querySelector('.form-error');
  
      errorBox.textContent = '';
      button.disabled = true;
      button.textContent = 'Aguarde…';
  
      try {
        await Blog.api(`/comments/${encodeURIComponent(deletingId)}`, { method: 'DELETE' });
  
        comments = comments.filter((c) => c._id !== deletingId);
        renderComments();
        deleteDialog.close();
        Blog.showToast('Comentário eliminado.');
      } catch (err) {
        if (err.status === 401) {
          deleteDialog.close();
          sessionExpired('A sessão expirou. Entre novamente para eliminar.');
        } else {
          errorBox.textContent = err.message;
        }
      } finally {
        button.disabled = false;
        button.textContent = 'Eliminar';
      }
    });
  
    // Entrar ou sair: mostra o formulário certo e os botões de cada comentário
    Auth.onChange(() => {
      renderCommentForm();
      renderComments();
    });
  
    /* ---------------------------------------------------------------
       Arranque
    ---------------------------------------------------------------- */
    async function load() {
      if (!postId) {
        showMissing('O endereço desta publicação está incompleto.');
        return;
      }
  
      const id = encodeURIComponent(postId);
  
      try {
        const [post, list] = await Promise.all([
          Blog.api(`/posts/${id}`),
          Blog.api(`/posts/${id}/comments`),
        ]);
  
        renderPost(post);
        comments = list;
        renderComments();
        renderCommentForm();
  
        statusBox.textContent = '';
        article.hidden = false;
      } catch (err) {
        if (err.status === 400 || err.status === 404) {
          showMissing('Esta publicação não existe ou foi eliminada.');
        } else {
          statusBox.textContent = err.message;
        }
      }
    }
  
    load();
  })();