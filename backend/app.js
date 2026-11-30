require('dotenv').config();

const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const jwt = require('jsonwebtoken');

const User = require('./models/user');
const Post = require('./models/post');
const Comment = require('./models/comment');

const app = express();

/* ------------------------------------------------------------------ */
/* Configuração                                                        */
/* ------------------------------------------------------------------ */
const PORT = process.env.PORT || 3000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/blog_ia';
const JWT_SECRET = process.env.JWT_SECRET || 'troque-este-segredo-em-producao';
const JWT_EXPIRES_IN = '7d';

app.use(cors());
app.use(express.json());

// O frontend é servido pelo próprio servidor
app.use(express.static(path.join(__dirname, '..', 'frontend')));

/* ------------------------------------------------------------------ */
/* Ligação à base de dados                                             */
/* ------------------------------------------------------------------ */
mongoose
  .connect(MONGO_URI)
  .then(() => console.log(`MongoDB ligado: ${MONGO_URI}`))
  .catch((err) => {
    console.error('Erro ao ligar ao MongoDB:', err.message);
    process.exit(1);
  });

/* ------------------------------------------------------------------ */
/* Funções auxiliares e middlewares                                    */
/* ------------------------------------------------------------------ */
const signToken = (user) =>
  jwt.sign({ id: user._id, role: user.role }, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN,
  });

// Envolve handlers async para que os erros cheguem ao error handler
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Verifica o token JWT e carrega o utilizador em req.user
const auth = wrap(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Autenticação necessária' });

  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch {
    return res.status(401).json({ message: 'Token inválido ou expirado' });
  }

  const user = await User.findById(payload.id);
  if (!user) return res.status(401).json({ message: 'Utilizador não encontrado' });

  req.user = user;
  next();
});

// Só deixa passar administradores (usar depois de auth)
const isAdmin = (req, res, next) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Acesso reservado ao administrador' });
  }
  next();
};

// Valida o formato do :id antes de consultar a base de dados
const validateId = (param) => (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params[param])) {
    return res.status(400).json({ message: 'ID inválido' });
  }
  next();
};

/* ------------------------------------------------------------------ */
/* Autenticação                                                        */
/* ------------------------------------------------------------------ */

// Cadastro + login automático
app.post(
  '/api/auth/register',
  wrap(async (req, res) => {
    const { name, phone, password } = req.body;
    if (!name || !phone || !password) {
      return res.status(400).json({ message: 'Nome, telefone e senha são obrigatórios' });
    }

    if (await User.exists({ phone: String(phone).trim() })) {
      return res.status(409).json({ message: 'Este telefone já está cadastrado' });
    }

    // O primeiro cadastro (ou qualquer um, se não houver admin) torna-se administrador
    const hasAdmin = await User.exists({ role: 'admin' });
    const user = await User.create({
      name,
      phone,
      password,
      role: hasAdmin ? 'user' : 'admin',
    });

    res.status(201).json({ user, token: signToken(user) });
  })
);

// Login por telefone e senha
app.post(
  '/api/auth/login',
  wrap(async (req, res) => {
    const { phone, password } = req.body;
    if (!phone || !password) {
      return res.status(400).json({ message: 'Telefone e senha são obrigatórios' });
    }

    const user = await User.findOne({ phone: String(phone).trim() }).select('+password');
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: 'Telefone ou senha incorretos' });
    }

    res.json({ user, token: signToken(user) });
  })
);

// Devolve o utilizador autenticado (útil para o frontend ao recarregar a página)
app.get('/api/auth/me', auth, (req, res) => {
  res.json({ user: req.user });
});

/* ------------------------------------------------------------------ */
/* Postagens                                                           */
/* ------------------------------------------------------------------ */

// Listar (público, com paginação)
app.get(
  '/api/posts',
  wrap(async (req, res) => {
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 10, 1), 50);

    const [posts, total] = await Promise.all([
      Post.find()
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('author', 'name'),
      Post.countDocuments(),
    ]);

    res.json({ posts, page, pages: Math.ceil(total / limit), total });
  })
);

// Ver uma (público)
app.get(
  '/api/posts/:id',
  validateId('id'),
  wrap(async (req, res) => {
    const post = await Post.findById(req.params.id).populate('author', 'name');
    if (!post) return res.status(404).json({ message: 'Postagem não encontrada' });
    res.json(post);
  })
);

// Criar (admin)
app.post(
  '/api/posts',
  auth,
  isAdmin,
  wrap(async (req, res) => {
    const { title, content } = req.body;
    const post = await Post.create({ title, content, author: req.user._id });
    res.status(201).json(await post.populate('author', 'name'));
  })
);

// Editar (admin)
app.put(
  '/api/posts/:id',
  auth,
  isAdmin,
  validateId('id'),
  wrap(async (req, res) => {
    const { title, content } = req.body;
    const post = await Post.findByIdAndUpdate(
      req.params.id,
      { title, content },
      { new: true, runValidators: true }
    ).populate('author', 'name');

    if (!post) return res.status(404).json({ message: 'Postagem não encontrada' });
    res.json(post);
  })
);

// Eliminar (admin) — remove também os comentários da postagem
app.delete(
  '/api/posts/:id',
  auth,
  isAdmin,
  validateId('id'),
  wrap(async (req, res) => {
    const post = await Post.findByIdAndDelete(req.params.id);
    if (!post) return res.status(404).json({ message: 'Postagem não encontrada' });

    await Comment.deleteMany({ post: post._id });
    res.json({ message: 'Postagem eliminada' });
  })
);

/* ------------------------------------------------------------------ */
/* Comentários                                                         */
/* ------------------------------------------------------------------ */

// Listar comentários de uma postagem (público)
app.get(
  '/api/posts/:id/comments',
  validateId('id'),
  wrap(async (req, res) => {
    if (!(await Post.exists({ _id: req.params.id }))) {
      return res.status(404).json({ message: 'Postagem não encontrada' });
    }

    const comments = await Comment.find({ post: req.params.id })
      .sort({ createdAt: 1 })
      .populate('user', 'name');

    res.json(comments);
  })
);

// Comentar (utilizador autenticado)
app.post(
  '/api/posts/:id/comments',
  auth,
  validateId('id'),
  wrap(async (req, res) => {
    if (!(await Post.exists({ _id: req.params.id }))) {
      return res.status(404).json({ message: 'Postagem não encontrada' });
    }

    const comment = await Comment.create({
      text: req.body.text,
      user: req.user._id,
      post: req.params.id,
    });

    res.status(201).json(await comment.populate('user', 'name'));
  })
);

// Editar o próprio comentário
app.put(
  '/api/comments/:id',
  auth,
  validateId('id'),
  wrap(async (req, res) => {
    const comment = await Comment.findById(req.params.id);
    if (!comment) return res.status(404).json({ message: 'Comentário não encontrado' });

    if (!comment.user.equals(req.user._id)) {
      return res.status(403).json({ message: 'Só pode editar os seus comentários' });
    }

    comment.text = req.body.text;
    await comment.save();
    res.json(await comment.populate('user', 'name'));
  })
);

// Eliminar: o autor do comentário ou o administrador
app.delete(
  '/api/comments/:id',
  auth,
  validateId('id'),
  wrap(async (req, res) => {
    const comment = await Comment.findById(req.params.id);
    if (!comment) return res.status(404).json({ message: 'Comentário não encontrado' });

    const isOwner = comment.user.equals(req.user._id);
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Sem permissão para eliminar este comentário' });
    }

    await comment.deleteOne();
    res.json({ message: 'Comentário eliminado' });
  })
);

/* ------------------------------------------------------------------ */
/* Erros                                                               */
/* ------------------------------------------------------------------ */

// Rota da API inexistente
app.use('/api', (req, res) => {
  res.status(404).json({ message: 'Rota não encontrada' });
});

// Tratamento centralizado de erros
app.use((err, req, res, next) => {
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ message: messages.join('. ') });
  }
  if (err.code === 11000) {
    return res.status(409).json({ message: 'Este telefone já está cadastrado' });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'JSON inválido' });
  }

  console.error(err);
  res.status(500).json({ message: 'Erro interno do servidor' });
});

/* ------------------------------------------------------------------ */
/* Arranque                                                            */
/* ------------------------------------------------------------------ */
app.listen(PORT, () => {
  console.log(`Servidor a correr em http://localhost:${PORT}`);
});