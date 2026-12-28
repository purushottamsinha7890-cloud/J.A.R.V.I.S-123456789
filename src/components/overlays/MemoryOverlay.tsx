import { useState, type FormEvent } from 'react';
import { Trash2, Plus, Search } from 'lucide-react';
import type { MemoryItem } from '../../types';
import { OverlayFrame } from './OverlayFrame';

interface MemoryOverlayProps {
  memories: MemoryItem[];
  onAdd: (fact: string, category: MemoryItem['category']) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onClose: () => void;
}

export function MemoryOverlay({
  memories,
  onAdd,
  onDelete,
  onClearAll,
  onClose,
}: MemoryOverlayProps) {
  const [fact, setFact] = useState('');
  const [category, setCategory] = useState<MemoryItem['category']>('profile');
  const [query, setQuery] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!fact.trim()) return;
    onAdd(fact.trim(), category);
    setFact('');
  };

  const filtered = memories.filter((m) =>
    `${m.fact} ${m.category}`.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <OverlayFrame
      title="MEMORY BANK"
      subtitle="Facts stored locally in your browser and supplied as context on every turn."
      onClose={onClose}
      footer={
        <>
          <span className="font-mono-num text-[10px]" style={{ color: 'var(--c-text-dim)' }}>
            {memories.length} STORED {memories.length === 1 ? 'FACT' : 'FACTS'}
          </span>
          {memories.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="font-mono-num text-[10px] tracking-[0.1em] cursor-pointer hover:underline"
              style={{ color: 'var(--c-red)' }}
            >
              CLEAR ALL
            </button>
          )}
        </>
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2 mb-4">
        <input
          type="text"
          value={fact}
          onChange={(e) => setFact(e.target.value)}
          placeholder="Add a fact to remember (e.g. I prefer TypeScript over JavaScript)"
          className="flex-1 px-3 py-2 text-xs border focus:outline-none"
          style={{
            backgroundColor: 'var(--c-dark)',
            borderColor: 'var(--c-border-a)',
            color: 'var(--c-white)',
          }}
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as MemoryItem['category'])}
          className="px-2.5 py-2 text-xs border focus:outline-none font-mono-num"
          style={{
            backgroundColor: 'var(--c-dark)',
            borderColor: 'var(--c-border-a)',
            color: 'var(--c-text)',
          }}
        >
          <option value="profile">Profile</option>
          <option value="preference">Preference</option>
          <option value="project">Project</option>
          <option value="location">Location</option>
        </select>
        <button
          type="submit"
          disabled={!fact.trim()}
          className="px-3.5 py-2 flex items-center justify-center gap-1.5 font-display text-xs font-semibold tracking-[0.14em] cursor-pointer disabled:opacity-45"
          style={{ backgroundColor: 'var(--c-pri)', color: 'var(--c-bg)' }}
        >
          <Plus className="w-3.5 h-3.5" />
          SAVE
        </button>
      </form>

      {memories.length > 0 && (
        <div className="relative mb-3">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--c-text-dim)' }} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter memories…"
            className="w-full pl-8 pr-3 py-1.5 text-xs border focus:outline-none"
            style={{
              backgroundColor: 'var(--c-dark)',
              borderColor: 'var(--c-border)',
              color: 'var(--c-text)',
            }}
          />
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="py-10 text-center">
          <p className="text-sm" style={{ color: 'var(--c-text-med)' }}>
            {memories.length === 0 ? 'No memories stored yet.' : 'No matching memories found.'}
          </p>
          <p className="text-xs mt-1" style={{ color: 'var(--c-text-dim)' }}>
            Mention facts about yourself in chat or add one above.
          </p>
        </div>
      ) : (
        <ul className="divide-y" style={{ borderColor: 'var(--c-border)' }}>
          {filtered.map((item) => (
            <li
              key={item.id}
              className="py-2.5 flex items-start justify-between gap-3"
              style={{ borderColor: 'var(--c-border)' }}
            >
              <div className="min-w-0">
                <p className="text-xs leading-relaxed" style={{ color: 'var(--c-white)' }}>
                  {item.fact}
                </p>
                <p className="font-mono-num text-[10px] mt-0.5" style={{ color: 'var(--c-text-dim)' }}>
                  {item.category} · {new Date(item.createdAt).toLocaleDateString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onDelete(item.id)}
                title="Delete memory"
                className="p-1.5 cursor-pointer hover:opacity-80 shrink-0"
                style={{ color: 'var(--c-text-dim)' }}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </OverlayFrame>
  );
}
