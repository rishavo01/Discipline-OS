import { useMemo, useState } from 'react';
import {
  Briefcase,
  Calendar,
  CheckCircle2,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Presentation,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type {
  AppSettings,
  SalesActivity,
  SalesActivityType,
  SalesLead,
  SalesStage,
} from '@/types/domain';
import { db } from '@/db/database';
import { formatShortDate } from '@/lib/dates';
import { cn, createId, formatNPR, SALES_STAGES } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import { Badge, EmptyState } from '@/components/ui/primitives';

interface SalesModuleProps {
  today: string;
  settings: AppSettings;
  leads: SalesLead[];
  activities: SalesActivity[];
}

export function SalesModule({ today, settings, leads, activities }: SalesModuleProps) {
  const [stageFilter, setStageFilter] = useState<SalesStage | 'all'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<SalesLead | null>(null);

  const [pharmacyName, setPharmacyName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [stage, setStage] = useState<SalesStage>('new_lead');
  const [estimatedValueNpr, setEstimatedValueNpr] = useState('15000');
  const [followUpDate, setFollowUpDate] = useState('');
  const [notes, setNotes] = useState('');

  const todayOutreachCount = useMemo(
    () => activities.filter((a) => a.date === today).length,
    [activities, today]
  );

  const targetOutreach = settings.dailyTargets.standard.salesContacts;
  const outreachPct = Math.min(100, Math.round((todayOutreachCount / Math.max(1, targetOutreach)) * 100));

  const demosCompleted = useMemo(
    () =>
      leads.filter((l) => l.demoCompleted).length +
      activities.filter((a) => a.type === 'demo').length,
    [leads, activities]
  );

  const payingCustomers = useMemo(
    () => leads.filter((l) => l.stage === 'paying_customer'),
    [leads]
  );

  const closedRevenueNpr = useMemo(
    () => payingCustomers.reduce((acc, l) => acc + l.estimatedValueNpr, 0),
    [payingCustomers]
  );

  const activePipelineNpr = useMemo(
    () =>
      leads
        .filter((l) => l.stage !== 'paying_customer' && l.stage !== 'lost')
        .reduce((acc, l) => acc + l.estimatedValueNpr, 0),
    [leads]
  );

  const conversionRate =
    leads.length > 0 ? Math.round((payingCustomers.length / leads.length) * 100) : 0;

  const upcomingFollowUps = useMemo(
    () =>
      leads
        .filter(
          (l) =>
            l.followUpDate &&
            l.stage !== 'paying_customer' &&
            l.stage !== 'lost'
        )
        .sort((a, b) => a.followUpDate.localeCompare(b.followUpDate)),
    [leads]
  );

  const filteredLeads = useMemo(() => {
    const base =
      stageFilter === 'all' ? leads : leads.filter((l) => l.stage === stageFilter);
    return [...base].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [leads, stageFilter]);

  const stageCounts = useMemo(() => {
    const counts: Record<SalesStage, number> = {
      new_lead: 0,
      contacted: 0,
      interested: 0,
      demo_scheduled: 0,
      negotiation: 0,
      paying_customer: 0,
      lost: 0,
    };
    leads.forEach((l) => {
      counts[l.stage] += 1;
    });
    return counts;
  }, [leads]);

  const openNewLead = () => {
    setEditingLead(null);
    setPharmacyName('');
    setContactPerson('');
    setPhone('');
    setLocation('');
    setStage('new_lead');
    setEstimatedValueNpr('15000');
    setFollowUpDate(today);
    setNotes('');
    setModalOpen(true);
  };

  const openEditLead = (lead: SalesLead) => {
    setEditingLead(lead);
    setPharmacyName(lead.pharmacyName);
    setContactPerson(lead.contactPerson);
    setPhone(lead.phone);
    setLocation(lead.location);
    setStage(lead.stage);
    setEstimatedValueNpr(String(lead.estimatedValueNpr));
    setFollowUpDate(lead.followUpDate);
    setNotes(lead.notes);
    setModalOpen(true);
  };

  const handleSaveLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pharmacyName.trim()) return;
    const now = new Date().toISOString();
    const val = Math.max(0, Number(estimatedValueNpr) || 0);

    if (editingLead) {
      await db.salesLeads.update(editingLead.id, {
        pharmacyName: pharmacyName.trim(),
        contactPerson: contactPerson.trim(),
        phone: phone.trim(),
        location: location.trim(),
        stage,
        estimatedValueNpr: val,
        followUpDate,
        notes: notes.trim(),
        updatedAt: now,
      });
    } else {
      const id = createId('lead');
      await db.salesLeads.put({
        id,
        pharmacyName: pharmacyName.trim(),
        contactPerson: contactPerson.trim(),
        phone: phone.trim(),
        location: location.trim(),
        stage,
        estimatedValueNpr: val,
        followUpDate,
        lastContactedDate: stage === 'new_lead' ? '' : today,
        demoCompleted: false,
        notes: notes.trim(),
        createdAt: now,
        updatedAt: now,
      });

      // If added directly as contacted or further, count as outreach activity today
      if (stage !== 'new_lead') {
        await db.salesActivities.put({
          id: createId('sact'),
          date: today,
          leadId: id,
          pharmacyName: pharmacyName.trim(),
          type: stage === 'paying_customer' ? 'conversion' : 'outreach',
          notes: `Added lead at stage: ${stage}`,
          createdAt: now,
        });
      }
    }

    setModalOpen(false);
  };

  const logLeadAction = async (lead: SalesLead, type: SalesActivityType) => {
    const now = new Date().toISOString();
    await db.salesActivities.put({
      id: createId('sact'),
      date: today,
      leadId: lead.id,
      pharmacyName: lead.pharmacyName,
      type,
      notes:
        type === 'demo'
          ? 'Product demonstration completed'
          : type === 'conversion'
            ? 'Converted to paying MeroPharma customer'
            : type === 'follow_up'
              ? 'Follow-up touchpoint'
              : 'Initial outreach contact',
      createdAt: now,
    });

    const nextStage: SalesStage =
      type === 'conversion'
        ? 'paying_customer'
        : type === 'demo' &&
            (lead.stage === 'new_lead' ||
              lead.stage === 'contacted' ||
              lead.stage === 'interested' ||
              lead.stage === 'demo_scheduled')
          ? 'negotiation'
          : type === 'outreach' && lead.stage === 'new_lead'
            ? 'contacted'
            : lead.stage;

    await db.salesLeads.update(lead.id, {
      stage: nextStage,
      lastContactedDate: today,
      demoCompleted: lead.demoCompleted || type === 'demo',
      updatedAt: now,
    });
  };

  const handleStageChange = async (lead: SalesLead, nextStage: SalesStage) => {
    const now = new Date().toISOString();
    await db.salesLeads.update(lead.id, { stage: nextStage, updatedAt: now });
    if (nextStage === 'paying_customer' && lead.stage !== 'paying_customer') {
      await db.salesActivities.put({
        id: createId('sact'),
        date: today,
        leadId: lead.id,
        pharmacyName: lead.pharmacyName,
        type: 'conversion',
        notes: 'Closed deal in NPR',
        createdAt: now,
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Sales KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Today&apos;s outreach</span>
            <span className="tabular-nums">{outreachPct}%</span>
          </div>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums">
            {todayOutreachCount}
            <span className="text-xs font-normal text-[var(--text-tertiary)]">
              {' '}
              / {targetOutreach}
            </span>
          </p>
          <div className="mt-2 h-1.5 rounded-full bg-[var(--bg-surface-elevated)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--cat-sales)] origin-left transition-[transform] duration-300"
              style={{ transform: `scaleX(${outreachPct / 100})` }}
            />
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <TrendingUp className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>Closed revenue</span>
          </div>
          <p className="mt-1.5 text-xl sm:text-2xl font-semibold tabular-nums truncate">
            {formatNPR(closedRevenueNpr)}
          </p>
          <p className="mt-1 text-[11px] text-[var(--text-tertiary)] tabular-nums">
            {payingCustomers.length} paying · {conversionRate}% conv.
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <Briefcase className="h-3.5 w-3.5 text-[var(--cat-sales)]" />
            <span>Open pipeline</span>
          </div>
          <p className="mt-1.5 text-xl sm:text-2xl font-semibold tabular-nums truncate">
            {formatNPR(activePipelineNpr)}
          </p>
          <p className="mt-1 text-[11px] text-[var(--text-tertiary)] tabular-nums">
            {leads.length} pharmacies tracked
          </p>
        </Card>

        <Card className="p-4 flex flex-col justify-between">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <Presentation className="h-3.5 w-3.5 text-[var(--cat-sales)]" />
            <span>Demos logged</span>
          </div>
          <div className="flex items-end justify-between gap-2 mt-1.5">
            <p className="text-2xl font-semibold tabular-nums">{demosCompleted}</p>
            <Button size="sm" onClick={openNewLead}>
              <Plus className="h-3.5 w-3.5" />
              Add lead
            </Button>
          </div>
        </Card>
      </div>

      {/* Interactive Pipeline Stage Selector */}
      <Card>
        <CardHeader className="flex-wrap">
          <CardTitle>MeroPharma Pharmacy Pipeline</CardTitle>
          <Button size="sm" onClick={openNewLead}>
            <Plus className="h-4 w-4" />
            Add pharmacy lead
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setStageFilter('all')}
              className={cn(
                'shrink-0 rounded-xl px-3 h-9 text-xs font-medium border transition-colors',
                stageFilter === 'all'
                  ? 'bg-[var(--cat-sales-soft)] border-[var(--cat-sales)]/40 text-[var(--cat-sales)]'
                  : 'bg-[var(--bg-surface-elevated)] border-[var(--border-hairline)] text-[var(--text-secondary)]'
              )}
            >
              All ({leads.length})
            </button>
            {SALES_STAGES.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStageFilter(st.id)}
                className={cn(
                  'shrink-0 rounded-xl px-3 h-9 text-xs font-medium border transition-colors tabular-nums',
                  stageFilter === st.id
                    ? 'bg-[var(--cat-sales-soft)] border-[var(--cat-sales)]/40 text-[var(--cat-sales)]'
                    : 'bg-[var(--bg-surface-elevated)] border-[var(--border-hairline)] text-[var(--text-secondary)]'
                )}
              >
                {st.label} ({stageCounts[st.id]})
              </button>
            ))}
          </div>

          {filteredLeads.length === 0 ? (
            <EmptyState
              icon={<Briefcase className="h-5 w-5" />}
              title={
                leads.length === 0
                  ? 'No pharmacy leads in CRM yet'
                  : 'No pharmacies in this stage'
              }
              description="Add local pharmacies you plan to visit or call for MeroPharma. Every logged outreach updates your daily sales target."
              action={
                <Button size="sm" onClick={openNewLead}>
                  <Plus className="h-4 w-4" />
                  Add first pharmacy
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredLeads.map((lead) => (
                <div
                  key={lead.id}
                  className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-elevated)] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{lead.pharmacyName}</p>
                        <p className="text-xs text-[var(--text-secondary)] truncate">
                          {lead.contactPerson || 'Owner / Manager'}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-[var(--accent-primary)] tabular-nums shrink-0">
                        {formatNPR(lead.estimatedValueNpr)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)]">
                      {lead.phone && (
                        <a
                          href={`tel:${lead.phone}`}
                          className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                        >
                          <Phone className="h-3 w-3" />
                          {lead.phone}
                        </a>
                      )}
                      {lead.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {lead.location}
                        </span>
                      )}
                      {lead.followUpDate && (
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 tabular-nums',
                            lead.followUpDate <= today &&
                              lead.stage !== 'paying_customer' &&
                              lead.stage !== 'lost'
                              ? 'text-[var(--cat-sales)] font-medium'
                              : ''
                          )}
                        >
                          <Calendar className="h-3 w-3" />
                          Follow-up {formatShortDate(lead.followUpDate)}
                        </span>
                      )}
                    </div>

                    {lead.notes && (
                      <p className="text-xs text-[var(--text-tertiary)] line-clamp-2">
                        {lead.notes}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2 pt-2 border-t border-[var(--border-hairline)]">
                    <div className="flex items-center justify-between gap-2">
                      <Select
                        aria-label={`Pipeline stage for ${lead.pharmacyName}`}
                        value={lead.stage}
                        onChange={(e) =>
                          handleStageChange(lead, e.target.value as SalesStage)
                        }
                        className="h-9 text-xs flex-1"
                      >
                        {SALES_STAGES.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.label}
                          </option>
                        ))}
                      </Select>
                      <button
                        type="button"
                        onClick={() => openEditLead(lead)}
                        aria-label={`Edit ${lead.pharmacyName}`}
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => db.salesLeads.delete(lead.id)}
                        aria-label={`Delete ${lead.pharmacyName}`}
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-surface)] text-[var(--text-tertiary)] hover:text-[var(--cat-discipline)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          logLeadAction(
                            lead,
                            lead.stage === 'new_lead' ? 'outreach' : 'follow_up'
                          )
                        }
                      >
                        Log contact
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => logLeadAction(lead, 'demo')}
                      >
                        Log demo
                      </Button>
                      {lead.stage !== 'paying_customer' && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => logLeadAction(lead, 'conversion')}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                          Won
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Upcoming Follow-ups */}
      <Card>
        <CardHeader>
          <CardTitle>Upcoming Follow-ups</CardTitle>
          <Badge tone="sales">{upcomingFollowUps.length} scheduled</Badge>
        </CardHeader>
        <CardContent>
          {upcomingFollowUps.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">
              Set a follow-up date on any pharmacy lead to keep your outreach queue sharp.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {upcomingFollowUps.slice(0, 8).map((lead) => {
                const overdue = lead.followUpDate < today;
                const dueToday = lead.followUpDate === today;
                return (
                  <li
                    key={lead.id}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{lead.pharmacyName}</p>
                      <p className="text-xs text-[var(--text-secondary)] truncate">
                        {lead.contactPerson || 'Contact'} · {lead.location || 'Nepal'} ·{' '}
                        {formatNPR(lead.estimatedValueNpr)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge
                        tone={overdue ? 'discipline' : dueToday ? 'sales' : 'neutral'}
                      >
                        {overdue
                          ? `Overdue (${formatShortDate(lead.followUpDate)})`
                          : dueToday
                            ? 'Due today'
                            : formatShortDate(lead.followUpDate)}
                      </Badge>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => logLeadAction(lead, 'follow_up')}
                      >
                        Done
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Add / Edit Lead Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent
          title={editingLead ? 'Edit pharmacy lead' : 'Add pharmacy lead'}
          description="Track MeroPharma sales outreach and deal value in NPR."
        >
          <form onSubmit={handleSaveLead} className="space-y-3.5">
            <div>
              <Label htmlFor="lead-pharmacy">Pharmacy name</Label>
              <Input
                id="lead-pharmacy"
                required
                placeholder="e.g., Lumbini Medico & Pharmacy"
                value={pharmacyName}
                onChange={(e) => setPharmacyName(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label htmlFor="lead-contact">Contact person</Label>
                <Input
                  id="lead-contact"
                  placeholder="Owner or pharmacist name"
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="lead-phone">Phone number</Label>
                <Input
                  id="lead-phone"
                  type="tel"
                  placeholder="98XXXXXXXX"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label htmlFor="lead-loc">Location</Label>
                <Input
                  id="lead-loc"
                  placeholder="e.g., New Baneshwor, Kathmandu"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="lead-val">Estimated deal value (NPR)</Label>
                <Input
                  id="lead-val"
                  type="number"
                  min={0}
                  step={500}
                  value={estimatedValueNpr}
                  onChange={(e) => setEstimatedValueNpr(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label htmlFor="lead-stage">Pipeline stage</Label>
                <Select
                  id="lead-stage"
                  value={stage}
                  onChange={(e) => setStage(e.target.value as SalesStage)}
                >
                  {SALES_STAGES.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="lead-followup">Follow-up date</Label>
                <Input
                  id="lead-followup"
                  type="date"
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                />
              </div>
            </div>

            <div>
              <Label htmlFor="lead-notes">Customer notes</Label>
              <Textarea
                id="lead-notes"
                placeholder="Current billing system, objections, decision maker..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">
                {editingLead ? 'Save changes' : 'Add lead'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
