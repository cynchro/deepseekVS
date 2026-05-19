(function () {
  const vscode = acquireVsCodeApi();

  const $messages = document.getElementById('messages');
  const $textarea  = document.getElementById('textarea');
  const $send      = document.getElementById('btn-send');
  const $clear     = document.getElementById('btn-clear');
  const $model     = document.getElementById('model-select');
  const $empty     = document.getElementById('empty');

  let streaming = false;
  let assistantEl = null;
  let rawContent  = '';

  // ── utils ───────────────────────────────────────────────────────────────────

  function esc(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  var BT = String.fromCharCode(96);
  var FENCE = new RegExp('^[ \\t]*' + BT + '{3}([\\s\\S]*?)' + BT + '{3}[ \\t]*$', 'gm');
  var INLINE_CODE = new RegExp(BT + '([^' + BT + '\\n]+)' + BT, 'g');

  function md(raw) {
    var parts = [];
    var last = 0, m;
    FENCE.lastIndex = 0;
    while ((m = FENCE.exec(raw)) !== null) {
      if (m.index > last) parts.push({ code: false, text: raw.slice(last, m.index) });
      var inner = m[1].replace(/^\n/, '');
      var nl    = inner.indexOf('\n');
      var lang  = nl > -1 ? inner.slice(0, nl) : '';
      var body  = nl > -1 ? inner.slice(nl + 1) : inner;
      parts.push({ code: true, lang: lang, text: body });
      last = m.index + m[0].length;
    }
    if (last < raw.length) parts.push({ code: false, text: raw.slice(last) });

    return parts.map(function(p) {
      if (p.code) {
        return '<div class="code-wrap">'
          + '<div class="code-header"><span>' + esc(p.lang) + '</span>'
          + '<button class="btn-copy" onclick="copyCode(this)">Copiar</button></div>'
          + '<pre><code>' + esc(p.text.replace(/\n$/, '')) + '</code></pre></div>';
      }
      return inline(p.text);
    }).join('');
  }

  function inline(t) {
    var codes = [];
    INLINE_CODE.lastIndex = 0;
    t = t.replace(INLINE_CODE, function(_, c) {
      codes.push(c);
      return '\x01C' + (codes.length - 1) + '\x01';
    });
    t = esc(t);
    t = t.replace(/^#{3} (.+)$/gm, '<h3>$1</h3>');
    t = t.replace(/^#{2} (.+)$/gm, '<h2>$1</h2>');
    t = t.replace(/^# (.+)$/gm,    '<h1>$1</h1>');
    t = t.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
    t = t.replace(/\*\*(.+?)\*\*/g,     '<strong>$1</strong>');
    t = t.replace(/\*(.+?)\*/g,         '<em>$1</em>');
    t = t.replace(/((?:^[-*] .+\n?)+)/gm, function(b) {
      return '<ul>' + b.trim().split('\n').map(function(l) {
        return '<li>' + l.replace(/^[-*] /, '') + '</li>';
      }).join('') + '</ul>';
    });
    t = t.replace(/((?:^\d+\. .+\n?)+)/gm, function(b) {
      return '<ol>' + b.trim().split('\n').map(function(l) {
        return '<li>' + l.replace(/^\d+\. /, '') + '</li>';
      }).join('') + '</ol>';
    });
    t = t.split(/\n{2,}/).map(function(p) {
      p = p.trim();
      if (!p || /^<(h\d|ul|ol|li|pre|div)/.test(p)) return p;
      return '<p>' + p.replace(/\n/g, '<br>') + '</p>';
    }).filter(Boolean).join('');
    t = t.replace(/\x01C(\d+)\x01/g, function(_, n) {
      return '<code>' + esc(codes[+n]) + '</code>';
    });
    return t;
  }

  function copyCode(btn) {
    var text = btn.closest('.code-wrap').querySelector('code').textContent;
    navigator.clipboard.writeText(text).then(function() {
      btn.textContent = '✓';
      setTimeout(function() { btn.textContent = 'Copiar'; }, 1500);
    }).catch(function() {});
  }
  window.copyCode = copyCode;

  function scrollEnd() { $messages.scrollTop = $messages.scrollHeight; }

  // ── mensajes ────────────────────────────────────────────────────────────────

  function addUser(text) {
    $empty.style.display = 'none';
    var el = document.createElement('div');
    el.className = 'msg user';
    el.textContent = text;
    $messages.appendChild(el);
    scrollEnd();
  }

  function startAssistant() {
    assistantEl = document.createElement('div');
    assistantEl.className = 'msg assistant';
    assistantEl.innerHTML = '<div class="thinking"><div class="dot"></div><div class="dot"></div><div class="dot"></div></div>';
    $messages.appendChild(assistantEl);
    rawContent = '';
    scrollEnd();
  }

  function appendToken(token) {
    rawContent += token;
    if (assistantEl) {
      assistantEl.innerHTML = '<span>' + esc(rawContent) + '</span><span class="cursor"></span>';
      scrollEnd();
    }
  }

  function finalize() {
    if (assistantEl) {
      assistantEl.innerHTML = md(rawContent);
      assistantEl = null;
      rawContent  = '';
      scrollEnd();
    }
  }

  function showError(text) {
    if (assistantEl) { assistantEl.remove(); assistantEl = null; }
    var el = document.createElement('div');
    el.className = 'msg assistant error';
    el.innerHTML = '<span style="opacity:.7">⚠</span> ' + esc(String(text));
    $messages.appendChild(el);
    scrollEnd();
  }

  // ── envío ────────────────────────────────────────────────────────────────────

  function send() {
    if (streaming) return;
    var text = $textarea.value.trim();
    if (!text) return;

    addUser(text);
    $textarea.value = '';
    resize();
    setBusy(true);
    startAssistant();
    vscode.postMessage({ type: 'ask', text: text, model: $model.value });
  }

  function setBusy(on) {
    streaming = on;
    $send.disabled = on;
    $send.textContent = on ? '◼' : '↑';
    $textarea.disabled = on;
    if (!on) $textarea.focus();
  }

  function resize() {
    $textarea.style.height = 'auto';
    $textarea.style.height = Math.min($textarea.scrollHeight, 160) + 'px';
  }

  $send.addEventListener('click', function() {
    if (streaming) {
      vscode.postMessage({ type: 'stop' });
    } else {
      send();
    }
  });

  $textarea.addEventListener('keydown', function(e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  });

  $textarea.addEventListener('input', resize);

  $clear.addEventListener('click', function() {
    while ($messages.firstChild) $messages.removeChild($messages.firstChild);
    $messages.appendChild($empty);
    $empty.style.display = '';
    assistantEl = null;
    rawContent  = '';
    setBusy(false);
    vscode.postMessage({ type: 'clear' });
  });

  // ── mensajes desde extension ─────────────────────────────────────────────────

  window.addEventListener('message', function(event) {
    var msg = event.data;
    switch (msg.type) {
      case 'token':  appendToken(msg.text); break;
      case 'done':   finalize(); setBusy(false); break;
      case 'error':  showError(msg.text); setBusy(false); break;
      case 'insert':
        $textarea.value += ($textarea.value && !$textarea.value.endsWith('\n') ? '\n' : '') + msg.text;
        resize(); $textarea.focus(); break;
      case 'focus':  $textarea.focus(); break;
    }
  });

  // Avisar a la extensión que el webview está listo
  vscode.postMessage({ type: 'ready' });
}());
