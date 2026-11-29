import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  Code2,
  FolderKanban,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { CodingLog, CodingProject, ProjectStatus } from '@/types/domain';
import { db } from '@/db/database';
import { formatShortDate } from '@/lib/dates';
import { cn, createId, formatMinutes } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import { Badge, EmptyState } from '@/components/ui/primitives';

interface CodingModuleProps {
  today: string;
  projects: CodingProject[];
  codingLogs: CodingLog[];
  onStartCodingTimer: () => void;
}

function parseList(raw: string): string[] {
  return raw
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function CodingModule({
  today,
  projects,
  codingLogs,
  onStartCodingTimer,
}: CodingModuleProps) {
  const activeProjects = useMemo(
    () => projects.filter((p) => p.status === 'active'),
    [projects]
  );

  const defaultProjectId =
    activeProjects.find((p) => p.isDefault)?.id ??
    activeProjects[0]?.id ??
    projects[0]?.id ??
    '';

  const [selectedProjectId, setSelectedProjectId] = useState(defaultProjectId);
  const [durationMinutes, setDurationMinutes] = useState('60');
  const [objective, setObjective] = useState('');
  const [featuresRaw, setFeaturesRaw] = useState('');
  const [bugsRaw, setBugsRaw] = useState('');
  const [skillsRaw, setSkillsRaw] = useState('');
  const [notes, setNotes] = useState('');

  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [newProjName, setNewProjName] = useState('');
  const [newProjDesc, setNewProjDesc] = useState('');

  const effectiveProjectId = selectedProjectId || defaultProjectId;

  const totalFeatures = useMemo(
    () => codingLogs.reduce((acc, l) => acc + l.featuresCompleted.length, 0),
    [codingLogs]
  );
  const totalBugs = useMemo(
    () => codingLogs.reduce((acc, l) => acc + l.bugsResolved.length, 0),
    [codingLogs]
  );
  const totalMinutes = useMemo(
    () => codingLogs.reduce((acc, l) => acc + l.durationMinutes, 0),
    [codingLogs]
  );

  const handleLogSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveProjectId || !objective.trim()) return;

    await db.codingLogs.put({
      id: createId('code'),
      date: today,
      projectId: effectiveProjectId,
      durationMinutes: Math.max(1, Number(durationMinutes) || 0),
      objective: objective.trim(),
      featuresCompleted: parseList(featuresRaw),
      bugsResolved: parseList(bugsRaw),
      skillsLearned: parseList(skillsRaw),
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
    });

    setObjective('');
    setFeaturesRaw('');
    setBugsRaw('');
    setSkillsRaw('');
    setNotes('');
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjName.trim()) return;
    const now = new Date().toISOString();
    const id = createId('proj');
    await db.codingProjects.put({
      id,
      name: newProjName.trim(),
      description: newProjDesc.trim(),
      status: activeProjects.length > 0 ? 'paused' : 'active',
      isDefault: false,
      createdAt: now,
      updatedAt: now,
    });
    setNewProjName('');
    setNewProjDesc('');
    setProjectModalOpen(false);
  };

  const updateProjectStatus = async (id: string, status: ProjectStatus) => {
    await db.codingProjects.update(id, {
      status,
      updatedAt: new Date().toISOString(),
    });
  };

  const sortedLogs = useMemo(
    () => [...codingLogs].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [codingLogs]
  );

  const projectNameById = useMemo(() => {
    const map = new Map<string, string>();
    projects.forEach((p) => map.set(p.id, p.name));
    return map;
  }, [projects]);

  return (
    <div className="space-y-5">
      {/* Output KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-4">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <CheckCircle2 className="h-3.5 w-3.5 text-[var(--cat-coding)]" />
            <span>Features shipped</span>
          </div>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums">{totalFeatures}</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <Bug className="h-3.5 w-3.5 text-[var(--cat-coding)]" />
            <span>Bugs resolved</span>
          </div>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums">{totalBugs}</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <Code2 className="h-3.5 w-3.5 text-[var(--cat-coding)]" />
            <span>Deep work logged</span>
          </div>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums">
            {formatMinutes(totalMinutes)}
          </p>
        </Card>
        <Card className="p-4 flex flex-col justify-between">
          <span className="text-xs text-[var(--text-secondary)]">Coding timer</span>
          <Button size="sm" onClick={onStartCodingTimer} className="mt-2 w-full">
            <Play className="h-3.5 w-3.5 fill-current" />
            Start 50m Sprint
          </Button>
        </Card>
      </div>

      {/* Output-First Session Logger + Project Focus Guardrail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Log Engineering Output</CardTitle>
            <Badge tone="coding">Output &gt; Hours</Badge>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleLogSession} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <Label htmlFor="code-proj">Active project</Label>
                  <Select
                    id="code-proj"
                    value={effectiveProjectId}
                    onChange={(e) => setSelectedProjectId(e.target.value)}
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.status})
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="code-min">Deep work (min)</Label>
                  <Input
                    id="code-min"
                    type="number"
                    min={1}
                    max={600}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="code-obj">Daily development objective</Label>
                <Input
                  id="code-obj"
                  required
                  placeholder="e.g., Build batch expiry alert query for MeroPharma inventory"
                  value={objective}
                  onChange={(e) => setObjective(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="code-feat">Completed features (comma-separated)</Label>
                  <Input
                    id="code-feat"
                    placeholder="Expiry alert banner, CSV export"
                    value={featuresRaw}
                    onChange={(e) => setFeaturesRaw(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="code-bugs">Bugs resolved (comma-separated)</Label>
                  <Input
                    id="code-bugs"
                    placeholder="Invoice rounding fix, token refresh"
                    value={bugsRaw}
                    onChange={(e) => setBugsRaw(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="code-skills">Skills learned</Label>
                <Input
                  id="code-skills"
                  placeholder="PostgreSQL indexing, React optimistic updates"
                  value={skillsRaw}
                  onChange={(e) => setSkillsRaw(e.target.value)}
                />
              </div>

              <div>
                <Label htmlFor="code-notes">Daily coding notes</Label>
                <Textarea
                  id="code-notes"
                  className="min-h-[68px]"
                  placeholder="Architecture decisions, blockers, next step tomorrow..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <Button type="submit">
                <Plus className="h-4 w-4" />
                Save Coding Output
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Projects Panel (Encouraging Finishing Existing Projects) */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Projects</CardTitle>
            <Button size="sm" variant="secondary" onClick={() => setProjectModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              New project
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {activeProjects.length > 1 && (
              <div className="rounded-xl bg-[var(--cat-sales-soft)] border border-[var(--cat-sales)]/25 p-3 text-xs text-[var(--cat-sales)] flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  You have {activeProjects.length} active projects. Finish shipping MeroPharma
                  milestones before splitting focus across new ideas.
                </span>
              </div>
            )}

            <ul className="space-y-2.5">
              {projects.map((project) => {
                const projLogs = codingLogs.filter((l) => l.projectId === project.id);
                const shipped = projLogs.reduce(
                  (acc, l) => acc + l.featuresCompleted.length,
                  0
                );
                return (
                  <li
                    key={project.id}
                    className={cn(
                      'rounded-2xl border p-4 space-y-2',
                      project.status === 'active'
                        ? 'border-[var(--cat-coding)]/35 bg-[var(--cat-coding-soft)]/35'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)]'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold">{project.name}</span>
                          {project.isDefault && <Badge tone="coding">Primary</Badge>}
                        </div>
                        {project.description && (
                          <p className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">
                            {project.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-[var(--text-tertiary)] tabular-nums">
                        {projLogs.length} sessions · {shipped} features
                      </span>
                      <Select
                        aria-label={`Status for ${project.name}`}
                        value={project.status}
                        onChange={(e) =>
                          updateProjectStatus(project.id, e.target.value as ProjectStatus)
                        }
                        className="h-8 w-28 text-xs px-2"
                      >
                        <option value="active">Active</option>
                        <option value="paused">Paused</option>
                        <option value="completed">Completed</option>
                      </Select>
                    </div>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      </div>

      {/* Session History */}
      <Card>
        <CardHeader>
          <CardTitle>Coding Session History</CardTitle>
          <Badge tone="neutral">{codingLogs.length} sessions</Badge>
        </CardHeader>
        <CardContent>
          {sortedLogs.length === 0 ? (
            <EmptyState
              icon={<FolderKanban className="h-5 w-5" />}
              title="No coding sessions logged yet"
              description="Log your next MeroPharma sprint with the exact features shipped and bugs resolved."
            />
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {sortedLogs.slice(0, 15).map((log) => (
                <li key={log.id} className="py-3.5 first:pt-0 last:pb-0 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge tone="coding">
                          {projectNameById.get(log.projectId) ?? 'Project'}
                        </Badge>
                        <span className="text-sm font-semibold">{log.objective}</span>
                      </div>
                      <p className="text-xs text-[var(--text-tertiary)] mt-0.5 tabular-nums">
                        {formatShortDate(log.date)} · {log.durationMinutes} min
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete session ${log.objective}`}
                      onClick={() => db.codingLogs.delete(log.id)}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-tertiary)] hover:text-[var(--cat-discipline)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {(log.featuresCompleted.length > 0 ||
                    log.bugsResolved.length > 0 ||
                    log.skillsLearned.length > 0) && (
                    <div className="flex flex-wrap gap-1.5">
                      {log.featuresCompleted.map((f) => (
                        <Badge key={`f-${f}`} tone="emerald">
                          <CheckCircle2 className="h-3 w-3" />
                          {f}
                        </Badge>
                      ))}
                      {log.bugsResolved.map((b) => (
                        <Badge key={`b-${b}`} tone="coding">
                          <Bug className="h-3 w-3" />
                          {b}
                        </Badge>
                      ))}
                      {log.skillsLearned.map((s) => (
                        <Badge key={`s-${s}`} tone="neutral">
                          <Sparkles className="h-3 w-3" />
                          {s}
                        </Badge>
                      ))}
                    </div>
                  )}

                  {log.notes && (
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {log.notes}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* New Project Modal with Finish-First Warning */}
      <Dialog open={projectModalOpen} onOpenChange={setProjectModalOpen}>
        <DialogContent
          title="Add coding project"
          description="Finish active projects before taking on new commitments."
        >
          <form onSubmit={handleCreateProject} className="space-y-4">
            {activeProjects.length > 0 && (
              <div className="rounded-xl bg-[var(--cat-sales-soft)] border border-[var(--cat-sales)]/25 p-3.5 text-xs text-[var(--cat-sales)] leading-relaxed">
                <strong>Finish-first reminder:</strong> {activeProjects[0].name} is currently
                active. New projects are created as <em>Paused</em> by default so you keep shipping
                MeroPharma first.
              </div>
            )}
            <div>
              <Label htmlFor="np-name">Project name</Label>
              <Input
                id="np-name"
                required
                placeholder="e.g., MeroPharma Mobile Companion"
                value={newProjName}
                onChange={(e) => setNewProjName(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="np-desc">Scope &amp; definition of done</Label>
              <Textarea
                id="np-desc"
                placeholder="What makes this project finished?"
                value={newProjDesc}
                onChange={(e) => setNewProjDesc(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setProjectModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Create project</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
