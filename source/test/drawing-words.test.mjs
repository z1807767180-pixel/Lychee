import assert from 'node:assert/strict';
import test from 'node:test';
import { advance, makeRoom, normalized, phrase, play, roomView } from '../server/drawing-game.mjs';
import { drawingWords } from '../server/drawing-words.mjs';

test('三个档位都有可提交的中文答案，同一答案只进一个词池', () => {
  assert.deepEqual(Object.keys(drawingWords).sort(), ['easy', 'hard', 'normal']);
  const seen = new Set();
  for (const [tier, words] of Object.entries(drawingWords)) {
    assert.ok(words.length, tier);
    for (const word of words) {
      assert.match(word, /^\p{Script=Han}+$/u);
      assert.equal(phrase(word), word);
      const key = normalized(word);
      assert.ok(!seen.has(key), `重复题词：${word}`);
      seen.add(key);
    }
  }
});

test('用户给出的难度标尺保留在对应词池', () => {
  assert.ok(drawingWords.easy.includes('灯塔'));
  assert.ok(drawingWords.easy.includes('鸡蛋'));
  assert.ok(drawingWords.normal.includes('对牛弹琴'));
});

for (const mode of ['timed', 'bluff']) {
  test(`${mode} 六人依次从易、标、难各选一题，同局候选不重出`, t => {
    const players = Array.from({ length: 6 }, (_, i) => ({ id: String(i), name: `画友${i + 1}`, score: 0 }));
    let now = 1;
    const room = makeRoom(mode, players[0], now);
    room.players.push(...players.slice(1));
    play(room, players[0].id, { op: 'start' }, now);
    const offered = new Set();
    const tiers = ['easy', 'normal', 'hard'];
    for (let turn = 0; turn < players.length; turn++) {
      const artist = players[turn].id;
      const view = roomView(room, artist, now);
      assert.equal(view.phase, 'choose');
      assert.deepEqual(view.choiceTiers, tiers);
      assert.equal(view.choices.length, tiers.length);
      assert.equal(roomView(room, players[(turn + 1) % players.length].id, now).choices, undefined);
      for (const [i, word] of view.choices.entries()) {
        assert.ok(drawingWords[tiers[i]].includes(word), word);
        assert.ok(!offered.has(word), word);
        offered.add(word);
      }
      if (turn < 3) t.diagnostic(view.choices.join(' / '));
      const answer = view.choices[turn % tiers.length];
      play(room, artist, { op: 'choose', serial: view.serial, text: answer }, ++now);
      assert.equal(room.answer, answer);
      while (room.phase !== 'choose' && room.phase !== 'finished') {
        assert.ok(room.deadline > now, room.phase);
        now = room.deadline;
        advance(room, now);
      }
    }
    assert.equal(room.phase, 'finished');
    assert.equal(room.history.length, players.length);
  });
}
