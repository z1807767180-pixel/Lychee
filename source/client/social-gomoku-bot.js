/* Local Gomoku interface. No account or board position leaves the browser. */
(() => {
  'use strict';
  const here = new URL('gomoku-bot/', document.currentScript.src);
  const size = 15;
  const levels = [
    { name: '入门', strength: 0, depth: 2, nodes: 120, ms: 100 },
    { name: '简单', strength: 25, depth: 4, nodes: 450, ms: 200 },
    { name: '标准', strength: 55, depth: 7, nodes: 2400, ms: 480 },
    { name: '困难', strength: 80, depth: 11, nodes: 12000, ms: 1100 },
    { name: '大师', strength: 100, depth: 18, nodes: 60000, ms: 2100 },
  ];
  function verdict(moves) {
    const last = moves[moves.length - 1];
    if (last === undefined) return null;
    const occupied = new Set(moves.filter((_, index) => index % 2 === (moves.length - 1) % 2));
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [1, 1],
      [1, -1],
    ]) {
      const line = [last];
      for (const sign of [-1, 1]) {
        let x = last % size,
          y = Math.floor(last / size);
        while (true) {
          x += dx * sign;
          y += dy * sign;
          if (x < 0 || y < 0 || x >= size || y >= size || !occupied.has(y * size + x)) break;
          line.push(y * size + x);
        }
      }
      if (line.length >= 5) return { winner: (moves.length - 1) % 2, line };
    }
    return moves.length === size * size ? { winner: null, line: [] } : null;
  }
  function restore(text) {
    if (!text) return null;
    try {
      const value = JSON.parse(text);
      if (
        value.version !== 1 ||
        !Number.isInteger(value.level) ||
        !levels[value.level] ||
        ![0, 1].includes(value.human) ||
        !Array.isArray(value.moves) ||
        value.moves.length > size * size
      )
        return null;
      const moves = [];
      for (const n of value.moves) {
        if (!Number.isInteger(n) || n < 0 || n >= size * size || moves.includes(n) || verdict(moves))
          return null;
        moves.push(n);
      }
      return { version: 1, level: value.level, human: value.human, moves };
    } catch {
      return null;
    }
  }
  function element(tag, text, className) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (className) el.className = className;
    return el;
  }
  function button(label, fn) {
    const b = element('button', label);
    b.type = 'button';
    b.onclick = fn;
    return b;
  }
  function mount({ node, accountId, back }) {
    if (!node || typeof accountId !== 'string' || !accountId) throw Error('需要已登录的荔枝账号');
    const css = new URL('runtime/board.css', here).href;
    if (!document.querySelector('link[data-rapfi-style]')) {
      const link = element('link');
      link.rel = 'stylesheet';
      link.href = css;
      link.dataset.rapfiStyle = '';
      document.head.append(link);
    }
    const key = 'lychee.gomoku.bot.v1.' + accountId;
    let raw = null,
      storageWarning = '';
    try {
      raw = localStorage.getItem(key);
    } catch {
      storageWarning = '此浏览器无法保存棋局。';
    }
    let game = restore(raw),
      selectedLevel = game?.level ?? 2,
      selectedHuman = game?.human ?? 0;
    if (raw && !game) storageWarning = '上次棋局无法读取，可以重新开局。';
    let worker = null,
      ready = false,
      busy = false,
      dead = false,
      timer,
      problem = '',
      confirmReset = false;
    const outer = element('div', undefined, 's8-direct-tool garden-app');
    outer.dataset.dest = 'gomoku';
    outer.dataset.skin = node.closest('.s8')?.dataset.skin || 'orchard';
    const main = element('section', undefined, 'gomoku bot-game');
    outer.append(main);
    node.replaceChildren(outer);
    const title = element('h2', '自己玩'),
      status = element('p', '', 'bot-status');
    status.setAttribute('aria-live', 'polite');
    const controls = element('div', undefined, 'bot-tools');
    function select(label, items, value, changed) {
      const l = element('label', label),
        s = element('select');
      s.setAttribute('aria-label', label);
      items.forEach((t, i) => {
        const o = element('option', t);
        o.value = i;
        s.append(o);
      });
      s.value = value;
      s.onchange = () => changed(Number(s.value));
      l.append(s);
      controls.append(l);
      return s;
    }
    const levelSelect = select(
      '难度',
      levels.map((l) => l.name),
      selectedLevel,
      (n) => {
        selectedLevel = n;
      },
    );
    const sideSelect = select('执子', ['我执黑先手', '我执白后手'], selectedHuman, (n) => {
      selectedHuman = n;
    });
    const board = element('div', undefined, 'gomoku-board');
    board.setAttribute('role', 'group');
    board.setAttribute('aria-label', '十五路五子棋棋盘');
    const squares = Array.from({ length: size * size }, (_, i) => {
      const loc = String.fromCharCode(65 + (i % size)) + (size - Math.floor(i / size));
      const b = button(loc, () => play(i));
      b.textContent = '';
      b.title = loc;
      b.setAttribute('aria-label', loc);
      board.append(b);
      return b;
    });
    const actions = element('div', undefined, 'bot-actions'),
      notice = element('p', '', 'bot-note');
    const start = button('开始对局', newGame),
      undo = button('悔棋', takeBack),
      restart = button('重新开局', () => {
        confirmReset = true;
        stop();
        display();
      }),
      retry = button('重新连接棋手', () => {
        problem = '';
        think();
      });
    const goBack = button('返回游戏大厅', () => {
      dispose();
      back?.();
    });
    const prompt = element('div', undefined, 'bot-confirm');
    prompt.append(
      element('span', '结束这盘棋并重新选择难度和执子？'),
      button('重新选择', () => {
        save(null);
        confirmReset = false;
        problem = '';
        display();
      }),
      button('继续这盘棋', () => {
        confirmReset = false;
        display();
        think();
      }),
    );
    const sourceLink = element('a', 'Rapfi 引擎与源码');
    sourceLink.href = new URL('source/index.html', here).href;
    sourceLink.target = '_blank';
    sourceLink.rel = 'noopener';
    const before = element('p', '黑方先手，横、竖或斜线连成五子即胜。', 'bot-note');
    const turn = () => game.moves.length % 2;
    function syncFromStorage() {
      try {
        const latest = localStorage.getItem(key);
        if (raw === latest) return false;
        raw = latest;
        stop();
        game = restore(latest);
        problem = '';
        confirmReset = false;
        display();
        think();
        return true;
      } catch {
        return false;
      }
    }
    function save(next) {
      game = next;
      const nextRaw = next ? JSON.stringify(next) : null;
      try {
        if (nextRaw) localStorage.setItem(key, nextRaw);
        else localStorage.removeItem(key);
        raw = nextRaw;
      } catch {
        storageWarning = '本局可继续，浏览器未能保存进度。';
      }
    }
    function stop() {
      clearTimeout(timer);
      if (worker) worker.terminate();
      worker = null;
      busy = false;
      ready = false;
    }
    function display() {
      if (dead) return;
      main.dataset.playing=String(!!game&&!verdict(game.moves));
      if (!game) {
        status.textContent = '选择难度和先后手';
        levelSelect.value = selectedLevel;
        sideSelect.value = selectedHuman;
        notice.textContent = storageWarning || '棋局保存在这台设备上。';
        actions.replaceChildren(start, goBack);
        main.replaceChildren(title, status, controls, before, actions, notice, sourceLink);
        return;
      }
      const end = verdict(game.moves),
        yourTurn = turn() === game.human;
      status.textContent = end
        ? end.winner === null
          ? '棋盘已满，平局'
          : end.winner === game.human
            ? '你赢了'
            : '电脑获胜'
        : problem || (!yourTurn ? (ready ? '电脑正在思考…' : '正在准备电脑棋手…') : '轮到你落子');
      notice.textContent =
        levels[game.level].name +
        ' · ' +
        (game.human === 0 ? '我执黑' : '我执白') +
        ' · ' +
        game.moves.length +
        ' 手' +
        (storageWarning ? ' · ' + storageWarning : '');
      const occupied = new Map(game.moves.map((n, i) => [n, i]));
      squares.forEach((b, i) => {
        const seq = occupied.get(i);
        b.replaceChildren();
        b.classList.toggle('bot-win', !!end?.line.includes(i));
        b.disabled = seq !== undefined || !yourTurn || !!end || !!problem || confirmReset;
        if (seq !== undefined) {
          const stone = element('i', undefined, seq % 2 === 0 ? 'black' : 'white');
          if (seq === game.moves.length - 1) stone.dataset.last = 'true';
          b.append(stone);
        }
        b.setAttribute(
          'aria-label',
          b.title + (seq === undefined ? ' 空点' : seq % 2 === 0 ? ' 黑棋' : ' 白棋'),
        );
      });
      undo.disabled = game.moves.length <= (game.human === 0 ? 0 : 1);
      actions.replaceChildren(...(problem ? [retry] : []), undo, restart, goBack);
      main.replaceChildren(
        title,
        status,
        notice,
        board,
        ...(confirmReset ? [prompt] : [actions]),
        sourceLink,
      );
    }
    function newGame() {
      if (dead || syncFromStorage()) return;
      stop();
      problem = '';
      confirmReset = false;
      save({ version: 1, level: selectedLevel, human: selectedHuman, moves: [] });
      display();
      think();
    }
    function play(n) {
      if (
        dead ||
        syncFromStorage() ||
        !game ||
        problem ||
        confirmReset ||
        busy ||
        turn() !== game.human ||
        game.moves.includes(n) ||
        verdict(game.moves)
      )
        return;
      save({ ...game, moves: [...game.moves, n] });
      display();
      think();
    }
    function takeBack() {
      if (dead || syncFromStorage() || !game || undo.disabled) return;
      const remove = turn() === game.human ? 2 : 1;
      stop();
      problem = '';
      save({ ...game, moves: game.moves.slice(0, -remove) });
      display();
      think();
    }
    function failed(w) {
      if (w !== worker || dead) return;
      stop();
      problem = '电脑棋手暂时无法应手，可重试或悔棋。';
      display();
    }
    function think() {
      if (
        dead ||
        busy ||
        confirmReset ||
        !game ||
        turn() === game.human ||
        verdict(game.moves) ||
        problem
      )
        return;
      if (!window.Worker || !window.WebAssembly) {
        problem = '此浏览器不支持本地电脑棋手，可返回大厅邀请好友。';
        display();
        return;
      }
      busy = true;
      if (!worker) {
        try {
          worker = new Worker(new URL('runtime/engine-worker.js', here).href);
        } catch {
          failed(null);
          return;
        }
      }
      const w = worker,
        level = levels[game.level];
      function send() {
        clearTimeout(timer);
        timer = setTimeout(() => failed(w), Math.max(10000, level.ms * 8));
        w.postMessage({ type: 'search', level, moves: game.moves.slice() });
      }
      w.onerror = () => failed(w);
      w.onmessage = ({ data }) => {
        if (dead || worker !== w) return;
        if (data.type === 'error') {
          failed(w);
          return;
        }
        if (data.type === 'ready') {
          ready = true;
          display();
          send();
          return;
        }
        if (data.type !== 'move' || !busy) return;
        if (syncFromStorage()) return;
        const { x, y } = data,
          n = y * size + x;
        if (
          !Number.isInteger(x) ||
          !Number.isInteger(y) ||
          x < 0 ||
          x >= size ||
          y < 0 ||
          y >= size ||
          game.moves.includes(n)
        ) {
          failed(w);
          return;
        }
        clearTimeout(timer);
        busy = false;
        save({ ...game, moves: [...game.moves, n] });
        display();
      };
      if (ready) send();
      else {
        timer = setTimeout(() => failed(w), 25000);
        w.postMessage({ type: 'load' });
      }
      display();
    }
    function changed(e) {
      if (e.key === key || e.key === null) syncFromStorage();
    }
    function dispose() {
      if (dead) return;
      dead = true;
      stop();
      window.removeEventListener('storage', changed);
    }
    window.addEventListener('storage', changed);
    display();
    think();
    return dispose;
  }
  window.LycheeGomokuBot = { mount };
})();
