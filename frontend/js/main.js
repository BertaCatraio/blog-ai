/* ---------------------------------------------------------------
   Página inicial: lista de publicações.
   Depende de api.js (objecto Blog); o login está em auth.js.
---------------------------------------------------------------- */
(() => {
  'use strict';

  const $ = (selector) => document.querySelector(selector);

  const postList = $('#post-list');
  const postsStatus = $('#posts-status');
  const loadMore = $('#load-more');

  let currentPage = 0;
  let totalPages = 1;
  let loading = false;

  function excerpt(content, max = 200) {
    const text = String(content).replace(/\s+/g, ' ').trim();
    if (text.length <= max) return text;
    return text.slice(0, text.lastIndexOf(' ', max) || max) + '…';
  }

  function renderPost(post) {
    const item = Blog.el('li', 'post');

    const date = Blog.el('time', 'post-date', Blog.formatDate(post.createdAt));
    date.dateTime = post.createdAt;

    const link = Blog.el('a', 'post-link', post.title);
    link.href = `post.html?id=${encodeURIComponent(post._id)}`;
    const title = Blog.el('h3', 'post-title');
    title.append(link);

    const body = Blog.el('div', 'post-body');
    body.append(
      title,
      Blog.el('p', 'post-excerpt', excerpt(post.content)),
      Blog.el('p', 'post-meta', `Por ${post.author?.name ?? 'Administrador'}`)
    );

    item.append(date, body);
    return item;
  }

  async function loadPosts() {
    if (loading) return;
    loading = true;
    loadMore.hidden = true;
    postsStatus.textContent = currentPage === 0 ? 'A carregar publicações…' : '';

    try {
      const data = await Blog.api(`/posts?page=${currentPage + 1}&limit=10`);
      currentPage = data.page;
      totalPages = data.pages;

      data.posts.forEach((post) => postList.append(renderPost(post)));

      postsStatus.textContent = postList.children.length ? '' : 'Ainda não há publicações.';
      loadMore.textContent = 'Ver mais publicações';
      loadMore.hidden = currentPage >= totalPages;
    } catch (err) {
      postsStatus.textContent = err.message;
      loadMore.textContent = 'Tentar de novo';
      loadMore.hidden = false;
    } finally {
      loading = false;
    }
  }

  loadMore.addEventListener('click', loadPosts);

  $('#year').textContent = new Date().getFullYear();
  loadPosts();
})();