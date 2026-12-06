import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase, errMsg } from '../lib/supabase';
import { ErrorBox, Spinner } from '../components/ui';

/** Link di invito: /join/class/CODICE oppure /join/workspace/CODICE */
export default function JoinPage() {
  const { kind, code } = useParams();
  const nav = useNavigate();
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    (async () => {
      const fn = kind === 'workspace' ? 'join_workspace' : 'join_class';
      const { data, error } = await supabase.rpc(fn, { code });
      if (error) return setError(errMsg(error));
      nav(kind === 'workspace' ? `/workspaces/${data}` : `/classes/${data}`, { replace: true });
    })();
  }, [kind, code, nav]);
  return <div className="mx-auto max-w-md p-10">{error ? <ErrorBox error={error} /> : <Spinner label="Accesso in corso…" />}</div>;
}
