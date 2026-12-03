// SPDX-License-Identifier: GPL-3.0-or-later
// The worker is dedicated to a single board. Leaving or undoing terminates pending native searches.
'use strict';
let engine;
const base = new URL('.', self.location.href);
const files = (name) => new URL(name.endsWith('.data') ? 'rapfi.data' : name, base).href;
self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') {
      importScripts(files('rapfi-single.js'));
      engine = await self.Rapfi({
        locateFile: files,
        onReceiveStdout(line) {
          const move = /^(\d{1,2}),(\d{1,2})$/.exec(line.trim());
          if (move) self.postMessage({ type: 'move', x: Number(move[1]), y: Number(move[2]) });
          else if (/^ERROR\b/.test(line)) self.postMessage({ type: 'error', reason: line });
          else if (line.includes('name="Rapfi"')) self.postMessage({ type: 'identity', about: line });
        },
        onReceiveStderr(line) {
          if (line) console.debug('Rapfi:', line);
        },
        onExit(code) {
          if (code) self.postMessage({ type: 'error', reason: 'engine exit ' + code });
        },
        onAbort() {
          self.postMessage({ type: 'error', reason: 'WASM aborted' });
        },
      });
      engine.sendCommand('ABOUT');
      self.postMessage({ type: 'ready' });
      return;
    }
    if (data.type !== 'search' || !engine) return;
    const { moves, level } = data;
    engine.sendCommand('START 15');
    for (const command of [
      'INFO rule 0',
      'INFO hash_size 4096',
      'INFO show_detail 0',
      'INFO strength ' + level.strength,
      'INFO max_depth ' + level.depth,
      'INFO max_node ' + level.nodes,
      'INFO timeout_turn ' + level.ms,
    ])
      engine.sendCommand(command);
    if (!moves.length) {
      engine.sendCommand('BEGIN');
      return;
    }
    const engineSide = moves.length % 2;
    const entries = moves.map((n, i) =>
      [n % 15, Math.floor(n / 15), i % 2 === engineSide ? 1 : 2].join(','),
    );
    engine.sendCommand(['BOARD', ...entries, 'DONE'].join('\n'));
  } catch (error) {
    self.postMessage({ type: 'error', reason: String(error) });
  }
};
