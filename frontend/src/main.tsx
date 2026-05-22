import React, { FormEvent, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

const apiUrl = import.meta.env.VITE_API_URL ?? "http://localhost:3333";

type Contact = {
  id: string;
  name: string;
  phone: string;
  createdAt: string;
};

type Campaign = {
  id: string;
  message: string;
  minDelaySeconds: number;
  maxDelaySeconds: number;
  createdAt: string;
  _count?: { queueItems: number };
};

type FlowStep = {
  id: string;
  order: number;
  message: string;
  delaySeconds: number;
};

type Flow = {
  id: string;
  name: string;
  createdAt: string;
  steps: FlowStep[];
  _count?: { executions: number };
};

type QueueItem = {
  id: string;
  message: string;
  scheduledAt: string;
  sentAt: string | null;
  status: string;
  attempts: number;
  error: string | null;
  contact: Contact;
  campaign: Campaign | null;
  flowExecution: { flow: Flow } | null;
  flowStep: FlowStep | null;
};

type Tab = "contacts" | "campaigns" | "flows" | "queue";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiUrl}${path}`, init);

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "Erro na requisicao");
  }

  return response.json() as Promise<T>;
}

function App() {
  const [tab, setTab] = useState<Tab>("contacts");
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [flows, setFlows] = useState<Flow[]>([]);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  const loadAll = async () => {
    const [loadedContacts, loadedCampaigns, loadedFlows, loadedQueue] = await Promise.all([
      request<Contact[]>("/contacts"),
      request<Campaign[]>("/campaigns"),
      request<Flow[]>("/flows"),
      request<QueueItem[]>("/queue")
    ]);

    setContacts(loadedContacts);
    setCampaigns(loadedCampaigns);
    setFlows(loadedFlows);
    setQueue(loadedQueue);
  };

  useEffect(() => {
    void loadAll().catch((error) => setMessage(error.message));
  }, []);

  useEffect(() => {
    if (tab !== "queue") {
      return;
    }

    const interval = window.setInterval(() => {
      void request<QueueItem[]>("/queue").then(setQueue).catch((error) => setMessage(error.message));
    }, 3000);

    return () => window.clearInterval(interval);
  }, [tab]);

  const currentTitle = useMemo(() => {
    return {
      contacts: "Contatos",
      campaigns: "Campanhas",
      flows: "Fluxos",
      queue: "Fila de envio"
    }[tab];
  }, [tab]);

  const stats = useMemo(
    () => [
      { label: "Contatos", value: contacts.length, tone: "green" },
      { label: "Campanhas", value: campaigns.length, tone: "blue" },
      { label: "Fluxos", value: flows.length, tone: "violet" },
      { label: "Pendentes", value: queue.filter((item) => item.status === "PENDING").length, tone: "amber" }
    ],
    [campaigns.length, contacts.length, flows.length, queue]
  );

  return (
    <main>
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">W</span>
          <div>
            <h1>Disparador WhatsApp</h1>
            <p>Campanhas simples, fluxos automaticos e worker persistente.</p>
          </div>
        </div>
        <nav>
          {(["contacts", "campaigns", "flows", "queue"] as Tab[]).map((item) => (
            <button
              key={item}
              className={tab === item ? "active" : ""}
              onClick={() => setTab(item)}
              aria-pressed={tab === item}
            >
              {{
                contacts: "Contatos",
                campaigns: "Campanhas",
                flows: "Fluxos",
                queue: "Fila"
              }[item]}
            </button>
          ))}
        </nav>
      </header>

      <section className="stats-grid" aria-label="Resumo da operacao">
        {stats.map((item) => (
          <article key={item.label} className={`stat-card ${item.tone}`}>
            <span>{item.label}</span>
            <strong>{item.value}</strong>
          </article>
        ))}
      </section>

      <section className="page-head">
        <div>
          <h2>{currentTitle}</h2>
          <p>Gerencie a operacao e acompanhe a fila em tempo quase real.</p>
        </div>
        <button className="ghost-button" onClick={() => void loadAll().catch((error) => setMessage(error.message))}>
          Atualizar
        </button>
      </section>

      {message && (
        <div className="notice">
          <span>{message}</span>
          <button onClick={() => setMessage(null)}>Fechar</button>
        </div>
      )}

      {tab === "contacts" && <ContactsPage contacts={contacts} reload={loadAll} setMessage={setMessage} />}
      {tab === "campaigns" && <CampaignsPage campaigns={campaigns} reload={loadAll} setMessage={setMessage} />}
      {tab === "flows" && <FlowsPage flows={flows} reload={loadAll} setMessage={setMessage} />}
      {tab === "queue" && <QueuePage queue={queue} />}
    </main>
  );
}

function ContactsPage({
  contacts,
  reload,
  setMessage
}: {
  contacts: Contact[];
  reload: () => Promise<void>;
  setMessage: (message: string | null) => void;
}) {
  const [file, setFile] = useState<File | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();

    if (!file) {
      setMessage("Selecione um CSV.");
      return;
    }

    const data = new FormData();
    data.append("file", file);

    const result = await request<{ imported: number }>("/contacts/import", {
      method: "POST",
      body: data
    });

    setMessage(`${result.imported} contatos importados ou atualizados.`);
    await reload();
  };

  return (
    <div className="layout">
      <form onSubmit={(event) => void submit(event).catch((error) => setMessage(error.message))} className="panel">
        <h3>Importar CSV</h3>
        <input type="file" accept=".csv,text/csv" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
        <button type="submit">Importar contatos</button>
      </form>

      <Table
        columns={["Nome", "Telefone", "Criado em"]}
        rows={contacts.map((contact) => [contact.name, contact.phone, formatDate(contact.createdAt)])}
        empty="Nenhum contato importado."
      />
    </div>
  );
}

function CampaignsPage({
  campaigns,
  reload,
  setMessage
}: {
  campaigns: Campaign[];
  reload: () => Promise<void>;
  setMessage: (message: string | null) => void;
}) {
  const [form, setForm] = useState({ message: "", minDelaySeconds: 1, maxDelaySeconds: 5 });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const result = await request<{ queued: number }>("/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form)
    });
    setForm({ message: "", minDelaySeconds: 1, maxDelaySeconds: 5 });
    setMessage(`${result.queued} mensagens adicionadas na fila.`);
    await reload();
  };

  return (
    <div className="layout">
      <form onSubmit={(event) => void submit(event).catch((error) => setMessage(error.message))} className="panel">
        <h3>Nova campanha</h3>
        <textarea
          placeholder="Mensagem"
          value={form.message}
          onChange={(event) => setForm({ ...form, message: event.target.value })}
        />
        <label>
          Delay minimo (segundos)
          <input
            type="number"
            min="0"
            value={form.minDelaySeconds}
            onChange={(event) => setForm({ ...form, minDelaySeconds: Number(event.target.value) })}
          />
        </label>
        <label>
          Delay maximo (segundos)
          <input
            type="number"
            min="0"
            value={form.maxDelaySeconds}
            onChange={(event) => setForm({ ...form, maxDelaySeconds: Number(event.target.value) })}
          />
        </label>
        <button type="submit">Criar campanha</button>
      </form>

      <Table
        columns={["Mensagem", "Delay", "Fila", "Criada em"]}
        rows={campaigns.map((campaign) => [
          campaign.message,
          `${campaign.minDelaySeconds}s - ${campaign.maxDelaySeconds}s`,
          String(campaign._count?.queueItems ?? 0),
          formatDate(campaign.createdAt)
        ])}
        empty="Nenhuma campanha criada."
      />
    </div>
  );
}

function FlowsPage({
  flows,
  reload,
  setMessage
}: {
  flows: Flow[];
  reload: () => Promise<void>;
  setMessage: (message: string | null) => void;
}) {
  const [flowName, setFlowName] = useState("");
  const [selectedFlowId, setSelectedFlowId] = useState("");
  const [step, setStep] = useState({ order: 1, message: "", delaySeconds: 0 });

  const selectedFlow = flows.find((flow) => flow.id === selectedFlowId) ?? flows[0];
  const activeFlowId = selectedFlow?.id ?? "";

  const createFlow = async (event: FormEvent) => {
    event.preventDefault();
    const flow = await request<Flow>("/flows", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: flowName })
    });
    setFlowName("");
    setSelectedFlowId(flow.id);
    setMessage("Fluxo criado.");
    await reload();
  };

  const addStep = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeFlowId) {
      setMessage("Crie um fluxo primeiro.");
      return;
    }

    await request(`/flows/${activeFlowId}/steps`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(step)
    });
    setStep({ order: step.order + 1, message: "", delaySeconds: 0 });
    setMessage("Etapa adicionada.");
    await reload();
  };

  const startFlow = async () => {
    if (!activeFlowId) {
      return;
    }

    const result = await request<{ executions: number; queued: number }>(`/flows/${activeFlowId}/start`, {
      method: "POST"
    });
    setMessage(`${result.executions} execucoes criadas e ${result.queued} mensagens agendadas.`);
    await reload();
  };

  return (
    <div className="layout">
      <div className="stack">
        <form onSubmit={(event) => void createFlow(event).catch((error) => setMessage(error.message))} className="panel">
          <h3>Novo fluxo</h3>
          <input placeholder="Nome do fluxo" value={flowName} onChange={(event) => setFlowName(event.target.value)} />
          <button type="submit">Criar fluxo</button>
        </form>

        <form onSubmit={(event) => void addStep(event).catch((error) => setMessage(error.message))} className="panel">
          <h3>Adicionar etapa</h3>
          <select value={activeFlowId} onChange={(event) => setSelectedFlowId(event.target.value)}>
            {flows.map((flow) => (
              <option key={flow.id} value={flow.id}>
                {flow.name}
              </option>
            ))}
          </select>
          <label>
            Ordem
            <input
              type="number"
              min="1"
              value={step.order}
              onChange={(event) => setStep({ ...step, order: Number(event.target.value) })}
            />
          </label>
          <textarea
            placeholder="Mensagem da etapa"
            value={step.message}
            onChange={(event) => setStep({ ...step, message: event.target.value })}
          />
          <label>
            Delay apos entrada no fluxo (segundos)
            <input
              type="number"
              min="0"
              value={step.delaySeconds}
              onChange={(event) => setStep({ ...step, delaySeconds: Number(event.target.value) })}
            />
          </label>
          <button type="submit">Adicionar etapa</button>
        </form>
      </div>

      <section className="panel grow">
        <div className="section-title">
          <h3>Fluxos cadastrados</h3>
          <button disabled={!activeFlowId} onClick={() => void startFlow().catch((error) => setMessage(error.message))}>
            Adicionar contatos ao fluxo
          </button>
        </div>
        {flows.length === 0 ? (
          <p className="empty">Nenhum fluxo criado.</p>
        ) : (
          <div className="flow-list">
            {flows.map((flow) => (
              <article key={flow.id} className="flow-card">
                <div className="flow-card-head">
                  <strong>{flow.name}</strong>
                  <span>{flow._count?.executions ?? 0} execucoes</span>
                </div>
                <ol>
                  {flow.steps.map((item) => (
                    <li key={item.id}>
                      #{item.order} em {item.delaySeconds}s: {item.message}
                    </li>
                  ))}
                </ol>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function QueuePage({ queue }: { queue: QueueItem[] }) {
  return (
    <Table
      columns={["Status", "Telefone", "Origem", "Mensagem", "Agendada", "Enviada", "Tentativas", "Erro"]}
      rows={queue.map((item) => [
        item.status,
        item.contact.phone,
        item.campaign ? "Campanha" : item.flowExecution ? `Fluxo: ${item.flowExecution.flow.name}` : "-",
        item.message,
        formatDate(item.scheduledAt),
        item.sentAt ? formatDate(item.sentAt) : "-",
        String(item.attempts),
        item.error ?? "-"
      ])}
      empty="Nenhuma mensagem na fila."
    />
  );
}

function Table({ columns, rows, empty }: { columns: string[]; rows: string[][]; empty: string }) {
  if (rows.length === 0) {
    return <p className="empty">{empty}</p>;
  }

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              {row.map((cell, cellIndex) => (
                <td key={cellIndex}>{columns[cellIndex] === "Status" ? <StatusBadge status={cell} /> : cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  return <span className={`status-badge ${status.toLowerCase()}`}>{status}</span>;
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "medium"
  }).format(new Date(value));
}

createRoot(document.getElementById("root")!).render(<App />);
