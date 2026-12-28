import { useState, type FormEvent } from 'react';
import { Lock, Unlock } from 'lucide-react';
import type { AssistantSettings } from '../../types';
import { generateSalt, hashPin } from '../../utils/crypto';
import { OverlayFrame } from './OverlayFrame';

interface SetupOverlayProps {
  settings: AssistantSettings;
  onSaveSettings: (next: AssistantSettings) => void;
  onRefreshWeather: (city: string) => void;
  onClearChat: () => void;
  onClose: () => void;
}

export function SetupOverlay({
  settings,
  onSaveSettings,
  onRefreshWeather,
  onClearChat,
  onClose,
}: SetupOverlayProps) {
  const [assistantName, setAssistantName] = useState(settings.assistantName);
  const [userName, setUserName] = useState(settings.userName);
  const [defaultCity, setDefaultCity] = useState(settings.defaultCity);
  const [newPin, setNewPin] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    const cleanCity = defaultCity.trim() || 'San Francisco';
    const next: AssistantSettings = {
      ...settings,
      assistantName: assistantName.trim() || 'JARVIS',
      userName: userName.trim(),
      defaultCity: cleanCity,
    };
    onSaveSettings(next);
    if (cleanCity !== settings.defaultCity) {
      onRefreshWeather(cleanCity);
    }
    setSavedNotice('Settings saved.');
    setTimeout(() => setSavedNotice(''), 2000);
  };

  const handleSetPin = async () => {
    const clean = newPin.trim();
    if (clean.length < 4) {
      setSavedNotice('PIN must be at least 4 characters.');
      return;
    }
    const salt = await generateSalt();
    const hash = await hashPin(clean, salt);
    onSaveSettings({ ...settings, lockPinSalt: salt, lockPinHash: hash });
    setNewPin('');
    setSavedNotice('Unlock PIN updated (stored as salted SHA-256 hash).');
    setTimeout(() => setSavedNotice(''), 2500);
  };

  const handleRemovePin = () => {
    onSaveSettings({ ...settings, lockPinSalt: null, lockPinHash: null });
    setSavedNotice('Unlock PIN removed.');
    setTimeout(() => setSavedNotice(''), 2000);
  };

  return (
    <OverlayFrame
      title="SETUP"
      subtitle="Identity, location defaults, and optional local PIN lock."
      onClose={onClose}
      footer={
        <>
          <span className="font-mono-num text-[10px]" style={{ color: 'var(--c-green)' }}>
            {savedNotice}
          </span>
          <button
            type="button"
            onClick={() => {
              onClearChat();
              setSavedNotice('Conversation cleared.');
            }}
            className="font-mono-num text-[10px] tracking-[0.1em] cursor-pointer hover:underline"
            style={{ color: 'var(--c-red)' }}
          >
            CLEAR CONVERSATION
          </button>
        </>
      }
    >
      <div className="space-y-6">
        <form onSubmit={handleSave} className="space-y-3 pb-5 border-b" style={{ borderColor: 'var(--c-border)' }}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="font-mono-num text-[10px] tracking-[0.14em]" style={{ color: 'var(--c-text-med)' }}>
                ASSISTANT NAME
              </span>
              <input
                type="text"
                value={assistantName}
                onChange={(e) => setAssistantName(e.target.value)}
                className="w-full px-3 py-2 text-xs border focus:outline-none"
                style={{
                  backgroundColor: 'var(--c-dark)',
                  borderColor: 'var(--c-border-a)',
                  color: 'var(--c-white)',
                }}
              />
            </label>
            <label className="block space-y-1">
              <span className="font-mono-num text-[10px] tracking-[0.14em]" style={{ color: 'var(--c-text-med)' }}>
                YOUR NAME
              </span>
              <input
                type="text"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                placeholder="Optional"
                className="w-full px-3 py-2 text-xs border focus:outline-none"
                style={{
                  backgroundColor: 'var(--c-dark)',
                  borderColor: 'var(--c-border-a)',
                  color: 'var(--c-white)',
                }}
              />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="font-mono-num text-[10px] tracking-[0.14em]" style={{ color: 'var(--c-text-med)' }}>
              DEFAULT WEATHER CITY
            </span>
            <input
              type="text"
              value={defaultCity}
              onChange={(e) => setDefaultCity(e.target.value)}
              placeholder="San Francisco"
              className="w-full px-3 py-2 text-xs border focus:outline-none"
              style={{
                backgroundColor: 'var(--c-dark)',
                borderColor: 'var(--c-border-a)',
                color: 'var(--c-white)',
              }}
            />
          </label>
          <button
            type="submit"
            className="px-4 py-2 font-display text-xs font-semibold tracking-[0.14em] cursor-pointer"
            style={{ backgroundColor: 'var(--c-pri)', color: 'var(--c-bg)' }}
          >
            SAVE PROFILE
          </button>
        </form>

        {/* Unlock PIN section */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono-num text-[10px] tracking-[0.14em]" style={{ color: 'var(--c-text-med)' }}>
              UNLOCK PIN
            </span>
            <span
              className="font-mono-num text-[10px] flex items-center gap-1"
              style={{ color: settings.lockPinHash ? 'var(--c-green)' : 'var(--c-text-dim)' }}
            >
              {settings.lockPinHash ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              {settings.lockPinHash ? 'ENABLED' : 'NOT SET'}
            </span>
          </div>
          <p className="text-xs" style={{ color: 'var(--c-text-dim)' }}>
            Only a salted SHA-256 hash is saved locally. The plaintext PIN is never stored.
          </p>
          <div className="flex gap-2">
            <input
              type="password"
              inputMode="numeric"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder="New PIN (4+ digits)"
              className="flex-1 px-3 py-2 text-xs border font-mono-num focus:outline-none"
              style={{
                backgroundColor: 'var(--c-dark)',
                borderColor: 'var(--c-border-a)',
                color: 'var(--c-white)',
              }}
            />
            <button
              type="button"
              onClick={handleSetPin}
              className="px-3.5 py-2 border font-mono-num text-[10px] tracking-[0.1em] cursor-pointer hover:bg-[var(--c-pri-gho)]"
              style={{ borderColor: 'var(--c-border-b)', color: 'var(--c-white)' }}
            >
              SET PIN
            </button>
            {settings.lockPinHash && (
              <button
                type="button"
                onClick={handleRemovePin}
                className="px-3 py-2 border font-mono-num text-[10px] tracking-[0.1em] cursor-pointer"
                style={{ borderColor: 'var(--c-red)', color: 'var(--c-red)' }}
              >
                REMOVE
              </button>
            )}
          </div>
        </div>
      </div>
    </OverlayFrame>
  );
}
