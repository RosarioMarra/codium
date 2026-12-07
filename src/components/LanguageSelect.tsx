import { LANGUAGES } from '../lib/languages';
import { remoteConfigured } from '../lib/runners';
import { Select } from './ui';

export default function LanguageSelect({ value, onChange, className }: { value: string; onChange: (v: string) => void; className?: string }) {
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} className={className}>
      <optgroup label="Eseguiti nel browser">
        {LANGUAGES.filter((l) => l.runner === 'browser').map((l) => (
          <option key={l.id} value={l.id}>{l.label}</option>
        ))}
      </optgroup>
      <optgroup label={remoteConfigured ? 'Server di esecuzione' : 'Server di esecuzione (non configurato)'}>
        {LANGUAGES.filter((l) => l.runner === 'remote').map((l) => (
          <option key={l.id} value={l.id}>{l.label}</option>
        ))}
      </optgroup>
    </Select>
  );
}
