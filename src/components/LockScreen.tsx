import { useState, type FormEvent } from 'react';
import { Lock, ArrowRight } from 'lucide-react';
import { verifyPin } from '../utils/crypto';

interface LockScreenProps {
  assistantName: string;
  pinSalt: string | null;
  pinHash: string | null;
  onUnlock: () => void;
}

export function LockScreen({ assistantName, pinSalt, pinHash, onUnlock }: LockScreenProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pin.trim() || checking) return;
    setChecking(true);
    setError('');
    const ok = await verifyPin(pin.trim(), pinSalt, pinHash);
    if (ok) {
      setPin('');
      onUnlock();
    } else {
      // Gentle slowdown like Mark LVIII lock screen
      await new Promise((r) => setTimeout(r, 650));
      setError('Incorrect PIN. Try again.');
      setPin('');
    }
    setChecking(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-6 backdrop-blur-xl"
      style={{ backgroundColor: 'color-mix(in srgb, var(--c-bg) 92%, transparent)' }}
    >
      <div
        className="relative w-full max-w-xs border p-6"
        style={{
          backgroundColor: 'var(--c-panel)',
          borderColor: 'var(--c-border-b)',
        }}
      >
        <span className="absolute -top-px -left-px w-3 h-3 border-t-2 border-l-2" style={{ borderColor: 'var(--c-pri)' }} />
        <span className="absolute -top-px -right-px w-3 h-3 border-t-2 border-r-2" style={{ borderColor: 'var(--c-pri)' }} />
        <span className="absolute -bottom-px -left-px w-3 h-3 border-b-2 border-l-2" style={{ borderColor: 'var(--c-pri)' }} />
        <span className="absolute -bottom-px -right-px w-3 h-3 border-b-2 border-r-2" style={{ borderColor: 'var(--c-pri)' }} />

        <div className="flex flex-col items-center text-center gap-3 mb-5">
          <div
            className="w-12 h-12 rounded-full border flex items-center justify-center"
            style={{ borderColor: 'var(--c-amb)', color: 'var(--c-amb)' }}
          >
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-xl tracking-[0.18em] font-semibold" style={{ color: 'var(--c-white)' }}>
              {assistantName.toUpperCase()} LOCKED
            </h1>
            <p className="text-xs mt-1" style={{ color: 'var(--c-text-dim)' }}>
              Voice and input are paused until unlocked.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="password"
            inputMode="numeric"
            autoFocus
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="Enter unlock PIN"
            className="w-full px-3 py-2 text-center font-mono-num tracking-[0.28em] text-sm border focus:outline-none"
            style={{
              backgroundColor: 'var(--c-dark)',
              borderColor: error ? 'var(--c-red)' : 'var(--c-border-b)',
              color: 'var(--c-white)',
            }}
          />
          {error && (
            <p className="text-xs text-center" style={{ color: 'var(--c-red)' }}>
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={checking || !pin.trim()}
            className="w-full py-2 px-4 font-display text-sm font-semibold tracking-[0.14em] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: 'var(--c-pri)',
              color: 'var(--c-bg)',
            }}
          >
            {checking ? 'VERIFYING…' : 'UNLOCK'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
