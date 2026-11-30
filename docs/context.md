# Projecto Blog 

## Objectivo 
Desenvolver um website de natureza blog com as funcionalidade de autenticaçao, de controlers de rotas de postagens e de comentarios em postagens

## Contexto 
```
.
├───backend
│   │   app.js
│   │
│   └───models
│           comment.js
│           post.js
│           user.js
│
└───frontend
    │   index.html
    │
    └───css
            style.css

```
## Instruçoes
1. Cadastro e autenticaçao
    - Qualquer pessoa podera se cadastrar no nosso website. O cadastro do administrador sera automatico sempre que nao  houver um administrador. Apos o cadastro o login devera ser feito automaticamente, entre tanto o login podera ser feito expontaneamente via formulario
    - Para o cadastro deve se solicitar nome, telefone, e senha
1. O administrador cadastrara as postagens num dashebord reservado ao administrador
1. Qualquer usuario autenticado podera comentar nas postagens
1. Conforme o contexto o nosso projecto esta devidido em front e uma api. O front sera em html,css, javascript e a api sera em node.js express e mongodb