---
layout: page
title: Contacto
subtitle: Escreva uma mensagem para este site
permalink: /contactos/
show: true
form: true
form_id: contacto
---

Tem uma pergunta, uma sugestão ou um erro para apontar? Escreva aqui em baixo.

A mensagem chega à caixa de entrada do serviço dos comentários (pasta
`comments-server`): leio-a em `<servidor>/admin`, no separador **Mensagens**,
depois de entrar com o `ADMIN_TOKEN`, e — quando o aviso por email está
ligado — também ao endereço configurado no Worker `form-mailer`.
**Responder a esse email responde a quem escreveu**, porque o endereço do
visitante vai em *Reply-To*.

- **Nome** e **mensagem** são obrigatórios; o **email** é opcional e só serve
  para responder.
- O endereço aparece no formulário para o serviço confirmar de que página veio a
  mensagem; não é mostrado a mais ninguém.
- O serviço limita as mensagens por visitante (3 em 10 minutos, por omissão) e
  guarda só um resumo do IP, para o limite funcionar sem guardar endereços.
- As mensagens apagam-se no painel, sem ficarem no site.

Se o formulário não aparecer, confirme **Definições › Formulário de contacto**
no gestor: o interruptor tem de estar ligado e o servidor preenchido.
