import { getData, now, replaceAll, uid, update, type Data } from './store';
import type { Announcement, ClassRow, Exercise, Submission, Workspace } from './types';

/**
 * Senza server, classi, consegne e progetti viaggiano come "pacchetti" JSON:
 * si copiano/incollano (o si salvano su file) e si importano nell'app di un altro utente.
 */
type Pkg =
  | { kind: 'codium-class'; v: 1; class: ClassRow; announcements: Announcement[]; exercises: Exercise[]; exportedAt: string }
  | { kind: 'codium-submissions'; v: 1; classId: string; studentId: string; studentName: string; submissions: Submission[]; exportedAt: string }
  | { kind: 'codium-project'; v: 1; workspace: Workspace; exportedAt: string }
  | { kind: 'codium-backup'; v: 1; data: Data; exportedAt: string };

const stringify = (p: Pkg) => JSON.stringify(p, null, 1);

/** Pacchetto classe per gli studenti: senza soluzioni e senza test nascosti. */
export function exportClassForStudents(classId: string): string {
  const d = getData();
  const cls = d.classes.find((c) => c.id === classId)!;
  return stringify({
    kind: 'codium-class',
    v: 1,
    class: { ...cls, myRole: 'student' },
    announcements: d.announcements.filter((a) => a.classId === classId),
    exercises: d.exercises
      .filter((e) => e.classId === classId && e.published)
      .map(({ solution: _s, ...e }) => ({ ...e, tests: e.tests.filter((t) => !t.is_hidden) })),
    exportedAt: now(),
  });
}

/** Copia completa per un altro docente (con soluzioni e test nascosti). */
export function exportClassForTeachers(classId: string): string {
  const d = getData();
  const cls = d.classes.find((c) => c.id === classId)!;
  return stringify({
    kind: 'codium-class',
    v: 1,
    class: { ...cls, myRole: 'teacher' },
    announcements: d.announcements.filter((a) => a.classId === classId),
    exercises: d.exercises.filter((e) => e.classId === classId),
    exportedAt: now(),
  });
}

export function exportMySubmissions(classId: string): string {
  const d = getData();
  const me = d.profile!;
  return stringify({
    kind: 'codium-submissions',
    v: 1,
    classId,
    studentId: me.id,
    studentName: me.name,
    submissions: d.submissions.filter((s) => s.classId === classId && s.studentId === me.id),
    exportedAt: now(),
  });
}

export function exportWorkspace(id: string): string {
  const ws = getData().workspaces.find((w) => w.id === id)!;
  const { yState: _y, ...rest } = ws;
  return stringify({ kind: 'codium-project', v: 1, workspace: rest, exportedAt: now() });
}

export function exportBackup(): string {
  return stringify({ kind: 'codium-backup', v: 1, data: getData(), exportedAt: now() });
}

export interface ImportResult {
  message: string;
  goTo?: string;
}

export function importPackage(text: string): ImportResult {
  let p: Pkg;
  try {
    p = JSON.parse(text);
  } catch {
    throw new Error('Il testo incollato non è un pacchetto Codium valido.');
  }
  switch (p?.kind) {
    case 'codium-class': {
      let added = 0;
      update((d) => {
        const existing = d.classes.find((c) => c.id === p.class.id);
        const myRole = existing?.myRole ?? p.class.myRole;
        d.classes = [...d.classes.filter((c) => c.id !== p.class.id), { ...p.class, myRole, archived: false, updatedAt: now() }];
        d.announcements = [...d.announcements.filter((a) => a.classId !== p.class.id), ...p.announcements];
        for (const ex of p.exercises) {
          const old = d.exercises.find((e) => e.id === ex.id);
          if (!old) added++;
          // il docente non perde soluzioni e test nascosti se reimporta un pacchetto per studenti
          const merged: Exercise =
            old && myRole === 'teacher'
              ? { ...ex, solution: old.solution ?? ex.solution, tests: ex.tests.length >= old.tests.length ? ex.tests : old.tests }
              : ex;
          d.exercises = [...d.exercises.filter((e) => e.id !== ex.id), merged];
        }
      });
      return { message: `Classe "${p.class.name}" importata (${p.exercises.length} esercizi, ${added} nuovi).`, goTo: `/classes/${p.class.id}` };
    }
    case 'codium-submissions': {
      const d = getData();
      const cls = d.classes.find((c) => c.id === p.classId);
      if (!cls) throw new Error('Questa consegna appartiene a una classe che non è presente in questo browser.');
      if (cls.myRole !== 'teacher') throw new Error('Solo il docente della classe può importare le consegne degli studenti.');
      update((dd) => {
        for (const s of p.submissions) {
          const old = dd.submissions.find((x) => x.id === s.id);
          // conserva voto e feedback già assegnati dal docente
          const merged = old ? { ...s, grade: old.grade, feedback: old.feedback, gradedAt: old.gradedAt } : s;
          dd.submissions = [...dd.submissions.filter((x) => x.id !== s.id), merged];
        }
      });
      return { message: `Importate ${p.submissions.length} consegne di ${p.studentName}.`, goTo: `/classes/${p.classId}` };
    }
    case 'codium-project': {
      const id = uid();
      update((d) => {
        d.workspaces.push({ ...p.workspace, id, name: p.workspace.name, createdAt: now(), updatedAt: now(), yState: undefined });
      });
      return { message: `Progetto "${p.workspace.name}" importato.`, goTo: `/workspaces/${id}` };
    }
    case 'codium-backup': {
      replaceAll(p.data);
      return { message: 'Backup ripristinato.', goTo: '/' };
    }
    default:
      throw new Error('Tipo di pacchetto non riconosciuto.');
  }
}
