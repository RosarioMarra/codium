import { Download } from 'lucide-react';
import { manualInstallHelp, usePwaInstall } from '../lib/pwa';
import { useDialog } from './dialogs';

/** Pulsante «Installa app»: installazione con un clic dove possibile, altrimenti istruzioni per il proprio dispositivo. */
export function InstallButton({ className, label = 'Installa app', iconOnly }: { className?: string; label?: string; iconOnly?: boolean }) {
  const pwa = usePwaInstall();
  const dialog = useDialog();
  if (!pwa.available) return null;
  const onClick = async () => {
    const r = await pwa.install();
    if (r === 'manual') await dialog.alert(manualInstallHelp(), 'Installa Codium');
  };
  return (
    <button onClick={() => void onClick()} className={className} title="Installa Codium come app sul dispositivo" aria-label={label}>
      <Download className="size-4" />
      {!iconOnly && <span>{label}</span>}
    </button>
  );
}
