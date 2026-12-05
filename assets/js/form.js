// Formulário de contacto: envia para o serviço dos comentários sem recarregar
// a página. O formulário só aparece com JavaScript; sem ele o `action` abriria
// uma página em JSON, por isso os textos de estado vêm do próprio HTML
// (data-ok, data-error, data-limit, data-offline em _includes/form.html).
(function () {
  var forms = document.querySelectorAll('form[data-form]');

  Array.prototype.forEach.call(forms, function (form) {
    var button = form.querySelector('button[type="submit"]');
    var status = form.querySelector('[data-form-status]');
    var idle = button ? button.textContent : '';

    function say(message, isError) {
      if (!status) return;
      status.textContent = message;
      status.classList.toggle('is-error', Boolean(isError));
    }

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (!form.reportValidity()) return;

      var data = {};
      Array.prototype.forEach.call(form.elements, function (field) {
        if (!field.name) return;
        data[field.name] = field.value;
      });

      if (button) {
        button.disabled = true;
        button.textContent = form.dataset.sending || '…';
      }
      say('', false);

      fetch(form.action, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(data),
      })
        .then(function (response) {
          if (response.status === 429) return { error: form.dataset.limit };
          if (!response.ok) return { error: form.dataset.error };
          return { ok: true };
        })
        .catch(function () {
          // Serviço inacessível ou sem rede: o visitante pode tentar outra vez.
          return { error: form.dataset.offline };
        })
        .then(function (result) {
          if (button) {
            button.disabled = false;
            button.textContent = idle;
          }
          if (result.ok) {
            form.reset();
            say(form.dataset.ok, false);
            return;
          }
          say(result.error || form.dataset.error, true);
        });
    });
  });
})();
