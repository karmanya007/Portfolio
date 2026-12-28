'use client';

import { useState } from 'react';

type Cell = 'x' | 'o' | null;
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

const winner = (b: Cell[]) => LINES.find(([a, c, d]) => b[a] && b[a] === b[c] && b[a] === b[d]);

/** Plays the rest of the game out. The visitor is x, the page is o. */
function minimax(b: Cell[], turn: 'x' | 'o'): { score: number; at: number } {
  if (winner(b)) return { score: turn === 'x' ? 10 : -10, at: -1 };
  let best = { score: turn === 'o' ? -Infinity : Infinity, at: -1 };
  b.forEach((cell, at) => {
    if (cell) return;
    const { score } = minimax(b.with(at, turn), turn === 'o' ? 'x' : 'o');
    if (turn === 'o' ? score > best.score : score < best.score) best = { score, at };
  });
  return best.at < 0 ? { score: 0, at: -1 } : best;
}

const EMPTY: Cell[] = Array(9).fill(null);

export default function TicTacToe() {
  const [board, setBoard] = useState(EMPTY);
  const [tally, setTally] = useState({ draws: 0, losses: 0 });
  const line = winner(board);
  const over = !!line || board.every(Boolean);

  const play = (i: number) => {
    if (over) return setBoard(EMPTY);
    if (board[i]) return;
    let next = board.with(i, 'x');
    if (!winner(next) && !next.every(Boolean)) next = next.with(minimax(next, 'o').at, 'o');
    setBoard(next);
    if (winner(next)) setTally((t) => ({ ...t, losses: t.losses + 1 }));
    else if (next.every(Boolean)) setTally((t) => ({ ...t, draws: t.draws + 1 }));
  };

  return (
    <div className="ttt">
      <div role="group" aria-label="Tic-tac-toe board">
        {board.map((c, i) => (
          <button
            key={i}
            type="button"
            onClick={() => play(i)}
            data-win={line?.includes(i) || undefined}
            aria-label={`Square ${i + 1}: ${c === 'x' ? 'you' : c === 'o' ? 'the page' : 'empty'}`}
          >
            <svg viewBox="0 0 40 40" aria-hidden="true">
              {c === 'x' && <path d="M10 10 30 30M30 10 10 30" />}
              {c === 'o' && <circle cx="20" cy="20" r="11" />}
            </svg>
          </button>
        ))}
      </div>
      <p role="status">
        {over ? (line ? 'I win. Tap the board to go again.' : 'A draw, which is the best you can get. Tap to go again.') : 'You go first.'}
        <br />
        <span>You 0, drawn {tally.draws}, me {tally.losses}</span>
      </p>
    </div>
  );
}
