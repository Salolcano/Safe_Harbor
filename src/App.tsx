import { useCallback, useEffect, useState } from "react";
import { PendingTxError, connectWallet, read, write } from "./lib/chain";
import { getContractAddress, saveContractAddress } from "./lib/config";
import templates from "./lib/templates.json";
import { Amendment, Attestation, RegistryFilter, Standard, StandardSummary, buildEvidenceJson, explainError, filterRegistry, isValidAddress, parseRequirementLines, shortAddress, validateEvidence, validateRequirements } from "./lib/helpers";

type Field = { key: string; label: string; long?: boolean; options?: string[]; value?: string };
function Form({ title, fields, onSend, busy }: { title: string; fields: Field[]; busy: boolean; onSend: (v: Record<string, string>) => void }) {
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.key, f.value ?? f.options?.[0] ?? ""])));
  return (
    <details className="box">
      <summary>{title}</summary>
      {fields.map((f) => {
        const p = { value: v[f.key] ?? "", onChange: (e: { target: { value: string } }) => setV({ ...v, [f.key]: e.target.value }) };
        return (
          <label key={f.key}>{f.label}
            {f.options ? <select {...p}>{f.options.map((o) => <option key={o}>{o}</option>)}</select> : f.long ? <textarea rows={5} {...p} /> : <input {...p} />}
          </label>
        );
      })}
      <button className="primary" disabled={busy} onClick={() => onSend(v)}>{title}</button>
    </details>
  );
}

function Card({ title, thumb, tone, meta, onClick }: { title: string; thumb: string; tone: string; meta: string; onClick: () => void }) {
  return (
    <button className="card" onClick={onClick}>
      <span className={`thumb ${tone}`}>{thumb}</span>
      <span className="info"><span className="avatar">{title[0]?.toUpperCase()}</span><span><b>{title}</b><small>{meta}</small></span></span>
    </button>
  );
}

export default function App() {
  const [page, setPage] = useState<"home" | "standards" | "watch" | "about">("home");
  const [menu, setMenu] = useState(true);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<RegistryFilter>("all");
  const [account, setAccount] = useState("");
  const [address, setAddress] = useState(getContractAddress());
  const [draft, setDraft] = useState("");
  const [list, setList] = useState<StandardSummary[]>([]);
  const [registry, setRegistry] = useState<Attestation[]>([]);
  const [std, setStd] = useState<Standard | null>(null);
  const [amends, setAmends] = useState<Amendment[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!isValidAddress(address)) return;
    try {
      setList(await read<StandardSummary[]>("list_standards", [1, 50]));
      setRegistry(await read<Attestation[]>("list_attestations", [0, 50]));
    } catch (e) { setNote(explainError(e)); }
  }, [address]);
  useEffect(() => { void load(); }, [load]);

  async function open(id: number) {
    try {
      setStd(await read<Standard>("get_standard", [id]));
      setAmends(await read<Amendment[]>("list_amendments", [id]));
      setPage("watch"); window.scrollTo(0, 0);
    } catch (e) { setNote(explainError(e)); }
  }

  async function send(fn: string, args: unknown[]) {
    if (!account) return setNote("Connect your wallet first.");
    setBusy(true); setNote("Waiting for validators. Keep this tab open.");
    try {
      await write(account, fn, args);
      await load(); if (std) await open(std.id);
      setNote("Done.");
    } catch (e) {
      setNote(e instanceof PendingTxError ? "Submitted but not yet confirmed. Do not send it again; refresh in a minute." : explainError(e));
    } finally { setBusy(false); }
  }

  const reqs = std?.versions.find((x) => x.version === std.current_version)?.requirements ?? [];
  const id = std?.id ?? 0;
  const results = filterRegistry(registry, query, filter);
  const go = (p: typeof page) => { setPage(p); setStd(null); };

  return (
    <>
      <header>
        <button className="icon" aria-label="Toggle menu" onClick={() => setMenu(!menu)}>☰</button>
        <button className="logo" onClick={() => go("home")}><span>🛡</span>Safeharbor</button>
        <input className="search" aria-label="Search the registry" placeholder="Search domains or standards" value={query} onChange={(e) => { setQuery(e.target.value); go("home"); }} />
        <button className="pill" onClick={async () => { try { setAccount(await connectWallet()); } catch (e) { setNote(explainError(e)); } }}>{account ? shortAddress(account) : "Connect wallet"}</button>
      </header>
      <div className={menu ? "shell" : "shell closed"}>
        <nav>
          {([["home", "⌂", "Home"], ["standards", "▤", "Standards"], ["about", "ⓘ", "About"]] as const).map(([p, i, l]) => (
            <button key={p} aria-current={page === p ? "page" : undefined} onClick={() => go(p)}><i>{i}</i>{l}</button>
          ))}
        </nav>
        <main>
          {note && <p className="box" role="status">{note}</p>}
          {!isValidAddress(address) && (
            <div className="box">
              <label>Contract address<input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="0x…" /></label>
              <button className="primary" onClick={() => { if (!isValidAddress(draft.trim())) return setNote("That is not a valid address."); saveContractAddress(draft); setAddress(draft.trim()); setNote(""); }}>Save address</button>
            </div>
          )}

          {page === "home" && (
            <>
              <div className="chips">
                {(["all", "meets", "gaps", "current", "outdated"] as RegistryFilter[]).map((f) => (
                  <button key={f} aria-pressed={f === filter} onClick={() => setFilter(f)}>{f[0].toUpperCase() + f.slice(1)}</button>
                ))}
              </div>
              <div className="grid">
                {results.map((a) => <Card key={a.id} title={a.subject} tone={a.status} thumb={`${a.pass_count}/${a.total} ${a.status}`} meta={`${a.standard_title}, v${a.standard_version}${a.is_current ? "" : " (outdated)"}`} onClick={() => void open(a.standard_id)} />)}
              </div>
              {!results.length && <p>No results yet. Open Standards to attest a domain.</p>}
            </>
          )}

          {page === "standards" && (
            <>
              {templates.map((t) => (
                <Form key={t.id} busy={busy} title={`Create: ${t.title}`} fields={[{ key: "t", label: "Title", value: t.title }, { key: "d", label: "Description", value: t.description }, { key: "r", label: "Requirements, one per line", long: true, value: t.requirements.join("\n") }]}
                  onSend={(v) => { const lines = parseRequirementLines(v.r); const bad = validateRequirements(lines); if (bad) return setNote(bad); void send("create_standard", [v.t, v.d, JSON.stringify(lines)]); }} />
              ))}
              <div className="grid">
                {list.map((s) => <Card key={s.id} title={s.title} tone="plain" thumb={`v${s.current_version}`} meta={`${s.requirement_count} requirements`} onClick={() => void open(s.id)} />)}
              </div>
            </>
          )}

          {page === "watch" && std && (
            <div className="watch" key={std.id}>
              <section>
                <div className="player"><h1>{std.title}</h1><ol>{reqs.map((r) => <li key={r.id}><b>{r.id}</b> {r.text}</li>)}</ol></div>
                <p>Version {std.current_version}, maintained by {shortAddress(std.maintainer)}. {std.description}</p>
                <Form key={`a${std.current_version}`} busy={busy} title="Attest a domain" fields={[{ key: "subject", label: "Domain, such as example.com" }, ...reqs.map((r) => ({ key: r.id, label: `${r.id}: page on that domain` }))]}
                  onSend={(v) => { const bad = validateEvidence(reqs, v); if (bad) return setNote(bad); void send("submit_attestation", [id, v.subject.trim(), buildEvidenceJson(reqs, v)]); }} />
                <Form busy={busy} title="Propose a change" fields={[{ key: "a", label: "Action", options: ["add", "edit", "remove"] }, { key: "r", label: "Requirement id (edit or remove)" }, { key: "t", label: "New text", long: true }, { key: "why", label: "Reason" }, { key: "u", label: "Supporting page (optional)" }]}
                  onSend={(v) => void send("propose_amendment", [id, v.a, v.r, v.t, v.why, v.u])} />
                <Form busy={busy} title="Manage standard" fields={[{ key: "a", label: "Task", options: ["add_curator", "remove_curator", "retire_subject", "revert_to_version", "open amendments", "close amendments"] }, { key: "x", label: "Address, domain or version number" }]}
                  onSend={(v) => v.a.endsWith("amendments") ? void send("set_amendments_open", [id, v.a.startsWith("open")]) : void send(v.a, [id, v.a === "revert_to_version" ? Number(v.x) : v.x.trim()])} />
                <h2>{amends.length} changes proposed</h2>
                {amends.map((m) => <p key={m.id} className="box"><b>{m.ruling}</b> {m.action}: {m.new_text || m.old_text}<small>{m.ruling_reason}</small></p>)}
              </section>
              <aside>
                {registry.filter((a) => a.standard_id === id).map((a) => (
                  <details key={a.id} className="box"><summary>{a.subject}: {a.status}</summary>
                    {a.results.map((r) => <p key={r.id}><a href={r.url} target="_blank" rel="noreferrer">{r.id} {r.verdict}</a><small>{r.reason}</small></p>)}
                  </details>
                ))}
              </aside>
            </div>
          )}

          {page === "about" && <div className="box"><h1>What a PASS means</h1><p>A page on the service’s own domain states what the requirement asks for. It does not prove the service is secure, and it is not permission to test it. Read the service’s own policy first.</p></div>}
        </main>
      </div>
    </>
  );
}
