'use client';

import { useState } from 'react';

const PEOPLE = [
  { id: 'a', x: 60, rooms: ['trip', 'flat'] },
  { id: 'b', x: 130, rooms: ['trip'] },
  { id: 'c', x: 200, rooms: ['trip'] },
  { id: 'd', x: 270, rooms: ['flat'] },
  { id: 'e', x: 340, rooms: [] },
];
const SCOPES = [
  { id: 'all', name: 'Everyone', says: 'A post outside any room is in the public feed.' },
  { id: 'trip', name: 'Trip room', says: 'Only the three people in the room can open it.' },
  { id: 'flat', name: 'Flat room', says: 'Same feature, different people. You are in both.' },
];

/** Who can read a post, by where it was posted. */
export default function Rooms() {
  const [scope, setScope] = useState('trip');
  const reads = (rooms: string[]) => scope === 'all' || rooms.includes(scope);
  return (
    <figure className="rooms">
      <div className="pick" role="group" aria-label="Post to">
        {SCOPES.map((s) => (
          <button key={s.id} type="button" aria-pressed={scope === s.id} onClick={() => setScope(s.id)}>
            {s.name}
          </button>
        ))}
      </div>
      <svg viewBox="0 0 400 226" role="img" aria-label={`${PEOPLE.filter((p) => reads(p.rooms)).length} of 5 people can read the post`}>
        {PEOPLE.map((p, i) => (
          <g key={p.id} className="person" data-on={reads(p.rooms) || undefined} style={{ transitionDelay: `${i * 45}ms` }}>
            <path d={`M200 46 C200 96 ${p.x} 78 ${p.x} 128`} />
            <circle cx={p.x} cy="152" r="13" />
            <path className="body" d={`M${p.x - 23} 200 a23 25 0 0 1 46 0 z`} />
          </g>
        ))}
        <g className="post">
          <rect x="158" y="10" width="84" height="44" rx="5" />
          <path d="M170 25h60M170 38h38" />
        </g>
        <text x="60" y="219" textAnchor="middle">you</text>
      </svg>
      <figcaption><span role="status">{SCOPES.find((s) => s.id === scope)!.says}</span></figcaption>
    </figure>
  );
}
