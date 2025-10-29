'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  differenceInMinutes,
  format,
  formatDistanceToNow,
  isAfter,
  isBefore,
  isToday,
  parseISO
} from 'date-fns';
import styles from './page.module.css';
import {
  CallLogEntry,
  CallTask,
  Customer,
  ScriptTemplate
} from '@/lib/types';
import {
  loadPersistedState,
  persistState
} from '@/lib/storage';
import {
  sampleCallTasks,
  sampleCustomers,
  sampleLogs,
  sampleScripts
} from '@/lib/sample-data';
import {
  customerFromTask,
  formatCallTime,
  getPriorityAccent
} from '@/lib/utils';

interface CallFormState {
  customerId: string;
  date: string;
  time: string;
}

interface CustomerFormState {
  name: string;
  business: string;
  phone: string;
  email: string;
  timezone: string;
  priority: 'hot' | 'warm' | 'cold';
  notes: string;
}

interface LogFormState {
  customerId: string;
  duration: string;
  sentiment: 'positive' | 'neutral' | 'negative';
  notes: string;
}

const defaultCallForm: CallFormState = {
  customerId: '',
  date: '',
  time: ''
};

const defaultCustomerForm: CustomerFormState = {
  name: '',
  business: '',
  phone: '',
  email: '',
  timezone: '',
  priority: 'warm',
  notes: ''
};

const defaultLogForm: LogFormState = {
  customerId: '',
  duration: '',
  sentiment: 'positive',
  notes: ''
};

function createTaskId() {
  return `task-${crypto.randomUUID()}`;
}

function createCustomerId() {
  return `cust-${crypto.randomUUID()}`;
}

function createLogId() {
  return `log-${crypto.randomUUID()}`;
}

function createScriptId() {
  return `script-${crypto.randomUUID()}`;
}

export default function HomePage() {
  const [customers, setCustomers] = useState<Customer[]>(sampleCustomers);
  const [callTasks, setCallTasks] = useState<CallTask[]>(sampleCallTasks);
  const [callLogs, setCallLogs] = useState<CallLogEntry[]>(sampleLogs);
  const [scripts, setScripts] = useState<ScriptTemplate[]>(sampleScripts);
  const [activeScriptId, setActiveScriptId] = useState<string | null>(
    sampleScripts[0]?.id ?? null
  );
  const [callForm, setCallForm] = useState<CallFormState>(defaultCallForm);
  const [customerForm, setCustomerForm] =
    useState<CustomerFormState>(defaultCustomerForm);
  const [logForm, setLogForm] = useState<LogFormState>(defaultLogForm);
  const [scriptDraft, setScriptDraft] = useState<ScriptTemplate | null>(
    sampleScripts[0] ?? null
  );

  useEffect(() => {
    const stored = loadPersistedState();
    if (stored) {
      setCustomers(stored.customers);
      setCallTasks(stored.callTasks);
      setCallLogs(stored.callLogs);
      setScripts(stored.scripts);
      setActiveScriptId(stored.scripts[0]?.id ?? null);
      setScriptDraft(stored.scripts[0] ?? null);
    }
  }, []);

  useEffect(() => {
    persistState({
      customers,
      callTasks,
      callLogs,
      scripts
    });
  }, [customers, callTasks, callLogs, scripts]);

  const activeScript = useMemo(
    () => scripts.find((script) => script.id === activeScriptId) ?? null,
    [scripts, activeScriptId]
  );

  useEffect(() => {
    if (activeScript) {
      setScriptDraft(activeScript);
    }
  }, [activeScript?.id]);

  const scheduledForToday = useMemo(() => {
    return callTasks.filter((task) =>
      isToday(parseISO(task.scheduledFor))
    ).length;
  }, [callTasks]);

  const completedCalls = useMemo(() => {
    return callTasks.filter((task) => task.outcome === 'connected').length;
  }, [callTasks]);

  const hotLeads = useMemo(
    () => customers.filter((customer) => customer.priority === 'hot').length,
    [customers]
  );

  const upcomingTasks = useMemo(() => {
    return [...callTasks]
      .filter((task) => task.outcome === 'pending' || !task.outcome)
      .sort((a, b) =>
        parseISO(a.scheduledFor).getTime() -
        parseISO(b.scheduledFor).getTime()
      );
  }, [callTasks]);

  const overdueTasks = upcomingTasks.filter((task) =>
    isBefore(parseISO(task.scheduledFor), new Date())
  );

  const nextTask = upcomingTasks[0] ?? null;

  const latestLogs = useMemo(
    () =>
      [...callLogs]
        .sort(
          (a, b) =>
            parseISO(b.timestamp).getTime() -
            parseISO(a.timestamp).getTime()
        )
        .slice(0, 6),
    [callLogs]
  );

  function handleScheduleCall(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!callForm.customerId || !callForm.date || !callForm.time) {
      return;
    }

    const scheduledFor = new Date(`${callForm.date}T${callForm.time}`);
    if (Number.isNaN(scheduledFor.getTime())) {
      return;
    }

    const task: CallTask = {
      id: createTaskId(),
      customerId: callForm.customerId,
      scheduledFor: scheduledFor.toISOString(),
      outcome: 'pending'
    };

    setCallTasks((prev) => [...prev, task]);
    setCallForm(defaultCallForm);
  }

  function handleUpdateCallOutcome(
    taskId: string,
    outcome: CallTask['outcome']
  ) {
    setCallTasks((prev) =>
      prev.map((task) =>
        task.id === taskId
          ? {
              ...task,
              outcome,
              summary:
                outcome === 'connected'
                  ? 'Call successful. Add notes in the log section.'
                  : task.summary
            }
          : task
      )
    );
  }

  function handleAddCustomer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!customerForm.name || !customerForm.business) {
      return;
    }

    const newCustomer: Customer = {
      id: createCustomerId(),
      name: customerForm.name,
      business: customerForm.business,
      phone: customerForm.phone,
      email: customerForm.email,
      timezone: customerForm.timezone || 'UTC',
      priority: customerForm.priority,
      notes: customerForm.notes,
      lastContacted: new Date().toISOString()
    };

    setCustomers((prev) => [newCustomer, ...prev]);
    setCustomerForm(defaultCustomerForm);
  }

  function handleLogCall(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!logForm.customerId || !logForm.duration || !logForm.notes) {
      return;
    }

    const entry: CallLogEntry = {
      id: createLogId(),
      customerId: logForm.customerId,
      timestamp: new Date().toISOString(),
      duration: Number.parseInt(logForm.duration, 10),
      sentiment: logForm.sentiment,
      notes: logForm.notes
    };

    setCallLogs((prev) => [entry, ...prev]);
    setLogForm(defaultLogForm);
  }

  function handleScriptFieldChange(
    field: keyof Omit<ScriptTemplate, 'id' | 'title'>,
    value: string
  ) {
    if (!scriptDraft) {
      return;
    }

    setScriptDraft({
      ...scriptDraft,
      [field]: value
    });
  }

  function handleScriptTitleChange(value: string) {
    if (!scriptDraft) {
      return;
    }

    setScriptDraft({
      ...scriptDraft,
      title: value
    });
  }

  function handleSaveScript() {
    if (!scriptDraft) {
      return;
    }

    setScripts((prev) =>
      prev.map((script) =>
        script.id === scriptDraft.id ? scriptDraft : script
      )
    );
  }

  function handleAddObjectionLine() {
    if (!scriptDraft) {
      return;
    }

    setScriptDraft({
      ...scriptDraft,
      objectionHandling: [
        ...scriptDraft.objectionHandling,
        'New objection response...'
      ]
    });
  }

  function handleUpdateObjectionLine(index: number, value: string) {
    if (!scriptDraft) {
      return;
    }

    const updated = [...scriptDraft.objectionHandling];
    updated[index] = value;
    setScriptDraft({
      ...scriptDraft,
      objectionHandling: updated
    });
  }

  function handleRemoveObjectionLine(index: number) {
    if (!scriptDraft) {
      return;
    }

    const updated = scriptDraft.objectionHandling.filter(
      (_, idx) => idx !== index
    );
    setScriptDraft({
      ...scriptDraft,
      objectionHandling: updated
    });
  }

  function handleCreateDuplicateScript() {
    if (!scriptDraft) {
      return;
    }

    const duplicated: ScriptTemplate = {
      ...scriptDraft,
      id: createScriptId(),
      title: `${scriptDraft.title} (Copy)`
    };

    setScripts((prev) => [duplicated, ...prev]);
    setActiveScriptId(duplicated.id);
  }

  function handleCreateBlankScript() {
    const blank: ScriptTemplate = {
      id: createScriptId(),
      title: 'Untitled Script',
      opening: '',
      discovery: '',
      pitch: '',
      closing: '',
      objectionHandling: []
    };

    setScripts((prev) => [blank, ...prev]);
    setActiveScriptId(blank.id);
    setScriptDraft(blank);
  }

  function priorityClass(priority: Customer['priority']) {
    switch (priority) {
      case 'hot':
        return `${styles.pill} ${styles.pillHot}`;
      case 'warm':
        return `${styles.pill} ${styles.pillWarm}`;
      default:
        return `${styles.pill} ${styles.pillCold}`;
    }
  }

  function renderCallQueue() {
    if (upcomingTasks.length === 0) {
      return (
        <div className={styles.emptyState}>
          No upcoming calls. Plan the next outreach so your pipeline keeps
          moving.
        </div>
      );
    }

    return upcomingTasks.map((task) => {
      const customer = customerFromTask(customers, task);
      if (!customer) {
        return null;
      }

      const isLate = isBefore(parseISO(task.scheduledFor), new Date());
      const minutesUntil = differenceInMinutes(
        parseISO(task.scheduledFor),
        new Date()
      );

      return (
        <div key={task.id} className={styles.callItem}>
          <div className={styles.callItemMeta}>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <span
                style={{ fontWeight: 600, fontSize: '1.05rem', color: '#0f172a' }}
              >
                {customer.name}
              </span>
              <span className={priorityClass(customer.priority)}>
                {getPriorityAccent(customer.priority).label}
              </span>
              {isLate ? (
                <span className={styles.tag}>Overdue</span>
              ) : (
                <span className={styles.tag}>
                  {minutesUntil <= 60
                    ? `In ${minutesUntil} min`
                    : formatCallTime(
                        task.scheduledFor,
                        customer.timezone
                      )}
                </span>
              )}
            </div>
            <div style={{ color: '#475569', fontSize: '0.95rem' }}>
              {customer.business} · {customer.phone} · {customer.timezone}
            </div>
            <div style={{ fontSize: '0.9rem', color: '#0f172a' }}>
              {customer.notes || 'No notes yet. Add context to stay sharp.'}
            </div>
          </div>
          <div className={styles.callItemActions}>
            <button
              type="button"
              className={styles.actionButton}
              onClick={() => handleUpdateCallOutcome(task.id, 'connected')}
            >
              Log as connected
            </button>
            <button
              type="button"
              className={`${styles.actionButton} ${styles.outlineButton}`}
              onClick={() => handleUpdateCallOutcome(task.id, 'voicemail')}
            >
              Went to voicemail
            </button>
            <button
              type="button"
              className={`${styles.actionButton} ${styles.outlineButton}`}
              onClick={() => handleUpdateCallOutcome(task.id, 'reschedule')}
            >
              Needs reschedule
            </button>
          </div>
        </div>
      );
    });
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.titleRow}>
          <h1>Freelance Call Control Agent</h1>
          {nextTask ? (
            <div className={styles.tag}>
              Next call ·{' '}
              {formatDistanceToNow(parseISO(nextTask.scheduledFor), {
                addSuffix: true
              })}
            </div>
          ) : null}
        </div>
        <p className={styles.subtitle}>
          Coordinate your client outreach, scripts, and live call execution from
          one adaptive cockpit. Track upcoming conversations, capture insights,
          and keep every customer in motion without leaving the page.
        </p>
      </header>

      <section className={styles.statGroup}>
        <div className={styles.stat}>
          <h3>Calls Today</h3>
          <span className={styles.statValue}>{scheduledForToday}</span>
          <span className={styles.statHint}>
            Keep your streak going with at least 3 quality conversations daily.
          </span>
        </div>
        <div className={styles.stat}>
          <h3>Connections</h3>
          <span className={styles.statValue}>{completedCalls}</span>
          <span className={styles.statHint}>
            Log every outcome to unlock follow-up automation cues.
          </span>
        </div>
        <div className={styles.stat}>
          <h3>Hot Leads</h3>
          <span className={styles.statValue}>{hotLeads}</span>
          <span className={styles.statHint}>
            Spotlight high intent contacts for morning outreach.
          </span>
        </div>
        <div className={styles.stat}>
          <h3>Overdue Calls</h3>
          <span className={styles.statValue}>{overdueTasks.length}</span>
          <span className={styles.statHint}>
            Reschedule or connect now to keep momentum healthy.
          </span>
        </div>
      </section>

      <section className={`${styles.grid} ${styles.gridColsTwo}`}>
        <article className={styles.card}>
          <div className={styles.cardTitle}>
            Call Queue
            <span style={{ color: '#64748b', fontSize: '0.9rem' }}>
              {upcomingTasks.length} open calls ·{' '}
              {overdueTasks.length} overdue
            </span>
          </div>
          {renderCallQueue()}
        </article>

        <article className={styles.card}>
          <div className={styles.cardTitle}>Schedule Next Call</div>
          <p className={styles.cardSubtitle}>
            Capture key follow-ups while the conversation is fresh. Calls save to
            the queue instantly.
          </p>
          <form className={styles.form} onSubmit={handleScheduleCall}>
            <div className={styles.formControl}>
              <label htmlFor="call-customer">Customer</label>
              <select
                id="call-customer"
                value={callForm.customerId}
                onChange={(event) =>
                  setCallForm((prev) => ({
                    ...prev,
                    customerId: event.target.value
                  }))
                }
              >
                <option value="">Select customer</option>
                {customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name} — {customer.business}
                  </option>
                ))}
              </select>
            </div>
            <div className={styles.formRow}>
              <div className={styles.formControl}>
                <label htmlFor="call-date">Date</label>
                <input
                  id="call-date"
                  type="date"
                  value={callForm.date}
                  onChange={(event) =>
                    setCallForm((prev) => ({
                      ...prev,
                      date: event.target.value
                    }))
                  }
                />
              </div>
              <div className={styles.formControl}>
                <label htmlFor="call-time">Time</label>
                <input
                  id="call-time"
                  type="time"
                  value={callForm.time}
                  onChange={(event) =>
                    setCallForm((prev) => ({
                      ...prev,
                      time: event.target.value
                    }))
                  }
                />
              </div>
            </div>
            <button type="submit" className={styles.actionButton}>
              Add to call queue
            </button>
          </form>
          <div className={styles.cardSubtitle}>
            Tip: Schedule follow-ups within 24 hours of a strong discovery call to
            make conversion 2× more likely.
          </div>
        </article>
      </section>

      <section className={`${styles.grid} ${styles.gridColsTwo}`}>
        <article className={styles.card}>
          <div className={styles.cardTitle}>
            Customers
            <span style={{ color: '#64748b', fontSize: '0.9rem' }}>
              {customers.length} accounts tracked
            </span>
          </div>
          <div className={styles.grid}>
            {customers.map((customer) => (
              <div key={customer.id} className={styles.scriptCard}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '0.75rem'
                  }}
                >
                  <div>
                    <h3 style={{ margin: '0', fontSize: '1.05rem' }}>
                      {customer.name}
                    </h3>
                    <span
                      style={{
                        color: '#475569',
                        fontSize: '0.9rem'
                      }}
                    >
                      {customer.business}
                    </span>
                  </div>
                  <span className={priorityClass(customer.priority)}>
                    {getPriorityAccent(customer.priority).label}
                  </span>
                </div>
                <div style={{ color: '#334155', fontSize: '0.9rem' }}>
                  <strong>Phone:</strong> {customer.phone || '—'}
                </div>
                <div style={{ color: '#334155', fontSize: '0.9rem' }}>
                  <strong>Email:</strong> {customer.email || '—'}
                </div>
                <div style={{ color: '#64748b', fontSize: '0.85rem' }}>
                  {customer.notes || 'Add contextual notes before a live call.'}
                </div>
                {customer.lastContacted ? (
                  <div style={{ fontSize: '0.8rem', color: '#0369a1' }}>
                    Last contacted{' '}
                    {formatDistanceToNow(parseISO(customer.lastContacted), {
                      addSuffix: true
                    })}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </article>

        <article className={styles.card}>
          <div className={styles.cardTitle}>Add Customer</div>
          <form className={styles.form} onSubmit={handleAddCustomer}>
            <div className={styles.formRow}>
              <div className={styles.formControl}>
                <label htmlFor="customer-name">Full name</label>
                <input
                  id="customer-name"
                  value={customerForm.name}
                  onChange={(event) =>
                    setCustomerForm((prev) => ({
                      ...prev,
                      name: event.target.value
                    }))
                  }
                />
              </div>
              <div className={styles.formControl}>
                <label htmlFor="customer-business">Business</label>
                <input
                  id="customer-business"
                  value={customerForm.business}
                  onChange={(event) =>
                    setCustomerForm((prev) => ({
                      ...prev,
                      business: event.target.value
                    }))
                  }
                />
              </div>
            </div>

            <div className={styles.formRow}>
              <div className={styles.formControl}>
                <label htmlFor="customer-phone">Phone</label>
                <input
                  id="customer-phone"
                  value={customerForm.phone}
                  onChange={(event) =>
                    setCustomerForm((prev) => ({
                      ...prev,
                      phone: event.target.value
                    }))
                  }
                />
              </div>
              <div className={styles.formControl}>
                <label htmlFor="customer-email">Email</label>
                <input
                  id="customer-email"
                  type="email"
                  value={customerForm.email}
                  onChange={(event) =>
                    setCustomerForm((prev) => ({
                      ...prev,
                      email: event.target.value
                    }))
                  }
                />
              </div>
            </div>

            <div className={styles.formRow}>
              <div className={styles.formControl}>
                <label htmlFor="customer-timezone">Timezone</label>
                <input
                  id="customer-timezone"
                  value={customerForm.timezone}
                  onChange={(event) =>
                    setCustomerForm((prev) => ({
                      ...prev,
                      timezone: event.target.value
                    }))
                  }
                  placeholder="e.g. America/New_York"
                />
              </div>
              <div className={styles.formControl}>
                <label htmlFor="customer-priority">Priority</label>
                <select
                  id="customer-priority"
                  value={customerForm.priority}
                  onChange={(event) =>
                    setCustomerForm((prev) => ({
                      ...prev,
                      priority: event.target.value as CustomerFormState['priority']
                    }))
                  }
                >
                  <option value="hot">Hot</option>
                  <option value="warm">Warm</option>
                  <option value="cold">Cold</option>
                </select>
              </div>
            </div>

            <div className={styles.formControl}>
              <label htmlFor="customer-notes">Notes</label>
              <textarea
                id="customer-notes"
                rows={3}
                value={customerForm.notes}
                onChange={(event) =>
                  setCustomerForm((prev) => ({
                    ...prev,
                    notes: event.target.value
                  }))
                }
              />
            </div>

            <button type="submit" className={styles.actionButton}>
              Save customer
            </button>
          </form>
        </article>
      </section>

      <section className={styles.grid}>
        <article className={styles.card}>
          <div className={styles.cardTitle}>
            Call Script Studio
            <span style={{ color: '#64748b', fontSize: '0.9rem' }}>
              Craft confident conversations
            </span>
          </div>
          <div className={styles.scriptGrid}>
            <div className={styles.scriptCard}>
              <h3 style={{ margin: 0 }}>Playbooks</h3>
              <div className={styles.grid}>
                {scripts.map((script) => (
                  <button
                    key={script.id}
                    type="button"
                    className={styles.actionButton}
                    style={{
                      background:
                        script.id === activeScriptId
                          ? '#0ea5e9'
                          : 'rgba(14,165,233,0.1)',
                      color:
                        script.id === activeScriptId ? '#fff' : '#0f172a',
                      border:
                        script.id === activeScriptId
                          ? 'none'
                          : '1px solid rgba(14,165,233,0.2)'
                    }}
                    onClick={() => {
                      setActiveScriptId(script.id);
                      setScriptDraft(script);
                    }}
                  >
                    {script.title}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={styles.actionButton}
                  onClick={handleCreateBlankScript}
                >
                  New script
                </button>
                <button
                  type="button"
                  className={`${styles.actionButton} ${styles.outlineButton}`}
                  onClick={handleCreateDuplicateScript}
                  disabled={!scriptDraft}
                  style={{ opacity: scriptDraft ? 1 : 0.5 }}
                >
                  Duplicate current
                </button>
              </div>
            </div>

            <div className={styles.scriptCard}>
              <div className={styles.form}>
                <div className={styles.formControl}>
                  <label htmlFor="script-title">Title</label>
                  <input
                    id="script-title"
                    value={scriptDraft?.title ?? ''}
                    onChange={(event) => handleScriptTitleChange(event.target.value)}
                  />
                </div>
                <div className={styles.formControl}>
                  <label htmlFor="script-opening">Opening</label>
                  <textarea
                    id="script-opening"
                    rows={3}
                    value={scriptDraft?.opening ?? ''}
                    onChange={(event) =>
                      handleScriptFieldChange('opening', event.target.value)
                    }
                  />
                </div>
                <div className={styles.formControl}>
                  <label htmlFor="script-discovery">Discovery</label>
                  <textarea
                    id="script-discovery"
                    rows={3}
                    value={scriptDraft?.discovery ?? ''}
                    onChange={(event) =>
                      handleScriptFieldChange('discovery', event.target.value)
                    }
                  />
                </div>
                <div className={styles.formControl}>
                  <label htmlFor="script-pitch">Value Pitch</label>
                  <textarea
                    id="script-pitch"
                    rows={3}
                    value={scriptDraft?.pitch ?? ''}
                    onChange={(event) =>
                      handleScriptFieldChange('pitch', event.target.value)
                    }
                  />
                </div>
                <div className={styles.formControl}>
                  <label htmlFor="script-closing">Closing</label>
                  <textarea
                    id="script-closing"
                    rows={3}
                    value={scriptDraft?.closing ?? ''}
                    onChange={(event) =>
                      handleScriptFieldChange('closing', event.target.value)
                    }
                  />
                </div>
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '0.5rem'
                    }}
                  >
                    <label
                      htmlFor="script-objections"
                      style={{
                        fontSize: '0.85rem',
                        fontWeight: 600,
                        color: '#0f172a'
                      }}
                    >
                      Objection Handling
                    </label>
                    <button
                      type="button"
                      className={`${styles.actionButton} ${styles.outlineButton}`}
                      onClick={handleAddObjectionLine}
                    >
                      Add response
                    </button>
                  </div>
                  <div className={styles.grid}>
                    {scriptDraft?.objectionHandling.map((line, index) => (
                      <div key={`${scriptDraft.id}-obj-${index}`} className={styles.formControl}>
                        <textarea
                          rows={2}
                          value={line}
                          onChange={(event) =>
                            handleUpdateObjectionLine(index, event.target.value)
                          }
                        />
                        <button
                          type="button"
                          className={`${styles.actionButton} ${styles.outlineButton}`}
                          onClick={() => handleRemoveObjectionLine(index)}
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  className={styles.actionButton}
                  onClick={handleSaveScript}
                  disabled={!scriptDraft}
                  style={{ opacity: scriptDraft ? 1 : 0.6 }}
                >
                  Save script updates
                </button>
              </div>
            </div>

            <div className={styles.scriptCard}>
              <h3 style={{ margin: 0 }}>Call Prep Checklist</h3>
              <ul style={{ paddingLeft: '1rem', margin: 0, color: '#0f172a' }}>
                <li>Confirm timezone alignment in calendar invite.</li>
                <li>Review last call summary and key objections.</li>
                <li>Highlight case study relevant to the lead&apos;s industry.</li>
                <li>Prepare clear next step before dialing.</li>
                <li>Document follow-up within 10 minutes post call.</li>
              </ul>
              {activeScript ? (
                <div style={{ fontSize: '0.85rem', color: '#0369a1' }}>
                  Current focus: <strong>{activeScript.title}</strong>
                </div>
              ) : null}
            </div>
          </div>
        </article>
      </section>

      <section className={`${styles.grid} ${styles.gridColsTwo}`}>
        <article className={styles.card}>
          <div className={styles.cardTitle}>Log Call Outcome</div>
          <form className={styles.form} onSubmit={handleLogCall}>
            <div className={styles.formControl}>
              <label htmlFor="log-customer">Customer</label>
              <select
                id="log-customer"
                value={logForm.customerId}
                onChange={(event) =>
                  setLogForm((prev) => ({
                    ...prev,
                    customerId: event.target.value
                  }))
                }
              >
                <option value="">Select customer</option>
                {customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name} — {customer.business}
                  </option>
                ))}
              </select>
            </div>
            <div className={styles.formRow}>
              <div className={styles.formControl}>
                <label htmlFor="log-duration">Duration (minutes)</label>
                <input
                  id="log-duration"
                  type="number"
                  min={1}
                  value={logForm.duration}
                  onChange={(event) =>
                    setLogForm((prev) => ({
                      ...prev,
                      duration: event.target.value
                    }))
                  }
                />
              </div>
              <div className={styles.formControl}>
                <label htmlFor="log-sentiment">Sentiment</label>
                <select
                  id="log-sentiment"
                  value={logForm.sentiment}
                  onChange={(event) =>
                    setLogForm((prev) => ({
                      ...prev,
                      sentiment: event.target.value as LogFormState['sentiment']
                    }))
                  }
                >
                  <option value="positive">Positive</option>
                  <option value="neutral">Neutral</option>
                  <option value="negative">Negative</option>
                </select>
              </div>
            </div>
            <div className={styles.formControl}>
              <label htmlFor="log-notes">Call notes</label>
              <textarea
                id="log-notes"
                rows={3}
                value={logForm.notes}
                onChange={(event) =>
                  setLogForm((prev) => ({
                    ...prev,
                    notes: event.target.value
                  }))
                }
                placeholder="Key insights, objections, follow-up tasks"
              />
            </div>
            <button type="submit" className={styles.actionButton}>
              Append to call log
            </button>
          </form>
        </article>

        <article className={styles.card}>
          <div className={styles.cardTitle}>Latest Conversations</div>
          {latestLogs.length === 0 ? (
            <div className={styles.emptyState}>
              No calls logged yet. Record a conversation to build momentum.
            </div>
          ) : (
            <div className={styles.timeline}>
              {latestLogs.map((log) => {
                const customer = customers.find(
                  (customerItem) => customerItem.id === log.customerId
                );

                let sentimentClass = styles.logSentimentNeutral;
                if (log.sentiment === 'positive') {
                  sentimentClass = styles.logSentimentPositive;
                } else if (log.sentiment === 'negative') {
                  sentimentClass = styles.logSentimentNegative;
                }

                return (
                  <div key={log.id} className={styles.timelineItem}>
                    <div className={styles.timelineBadge} />
                    <div className={styles.timelineHeading}>
                      {customer?.name ?? 'Unknown contact'} ·{' '}
                      <span className={sentimentClass}>{log.sentiment}</span>
                    </div>
                    <div className={styles.timelineMeta}>
                      {format(parseISO(log.timestamp), 'MMM d, p')} ·{' '}
                      {log.duration} min
                    </div>
                    <div style={{ color: '#0f172a', fontSize: '0.9rem' }}>
                      {log.notes}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </article>
      </section>
    </main>
  );
}
