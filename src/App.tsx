import { AppShell } from "@desrius/app-shell";
import { useEffect, useMemo, useRef, useState } from "react";
import { authClient, useSession } from "./auth";
import {
  calculate,
  defaultInput,
  money,
  percent,
  states,
  transferTaxFor,
  type CalculatorInput,
  type Scenario
} from "./calculator";
import { knowledge, researchSources } from "./knowledge";

type NumberField = Exclude<keyof CalculatorInput, "name" | "state" | "brokerMode">;

const fieldSections: { title: string; description: string; fields: { key: NumberField; label: string; suffix?: string; step?: number; help?: string }[] }[] = [
  {
    title: "Haushalt & Tragbarkeit",
    description: "Rechne mit dauerhaft verfügbarem Netto, nicht mit Boni oder künftigem Einkommen.",
    fields: [
      { key: "netIncome", label: "Netto-Haushaltseinkommen", suffix: "€/Monat", step: 100 },
      { key: "housingRatio", label: "Wohnkosten-Anteil", suffix: "%", step: 1, help: "30 % sehr konservativ, 35 % guter Planungswert" },
      { key: "existingDebt", label: "Bestehende Kreditraten", suffix: "€/Monat", step: 50 },
      { key: "monthlyNonLoanCosts", label: "Laufende Hauskosten ohne Darlehen", suffix: "€/Monat", step: 25, help: "Heizung, Hausgeld, Grundsteuer, Versicherung und Instandhaltung" }
    ]
  },
  {
    title: "Eigenmittel & Puffer",
    description: "Nur sofort verfügbare Mittel ansetzen und eine Reserve unangetastet lassen.",
    fields: [
      { key: "equity", label: "Verfügbares Eigenkapital", suffix: "€", step: 1000 },
      { key: "renovation", label: "Renovierung & Umzug", suffix: "€", step: 1000 },
      { key: "livingCostBuffer", label: "Monatlicher Sicherheits-Puffer", suffix: "€/Monat", step: 50, help: "Ein Jahr wird vor der Finanzierung als Reserve geschützt" }
    ]
  },
  {
    title: "Kredit & Nebenkosten",
    description: "Der Zinssatz ist ein Planungssatz. Vergleiche immer den effektiven Jahreszins echter Angebote.",
    fields: [
      { key: "interestRate", label: "Sollzins", suffix: "% p.a.", step: .1 },
      { key: "repaymentRate", label: "Anfangstilgung", suffix: "% p.a.", step: .1, help: "Empfehlung: mindestens 2 %, meist sinnvoll 2,5–3 %" },
      { key: "fixedInterestYears", label: "Zinsbindung", suffix: "Jahre", step: 1 },
      { key: "notaryRate", label: "Notar & Grundbuch", suffix: "%", step: .1, help: "Planungswert; tatsächliche GNotKG-Kosten können abweichen" },
      { key: "maintenanceReservePercent", label: "Instandhaltung Bausubstanz", suffix: "% p.a.", step: .1, help: "Langfristige Orientierung; nur für Anzeige, nicht Teil der Maximalpreisformel" }
    ]
  }
];

function formatNumberInput(value: number) {
  return value === 0 ? "" : String(value).replace(".", ",");
}

function NumberInput({
  field,
  input,
  onChange
}: {
  field: typeof fieldSections[number]["fields"][number];
  input: CalculatorInput;
  onChange: (key: NumberField, value: number) => void;
}) {
  const numberValue = input[field.key];
  const [draft, setDraft] = useState(formatNumberInput(numberValue));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setDraft(formatNumberInput(numberValue));
  }, [numberValue]);

  return (
    <label className="field">
      <span className="field-label">{field.label}</span>
      <span className="input-wrap">
        <input
          type="text"
          pattern="[0-9]*[.,]?[0-9]*"
          value={draft}
          onFocus={() => { focused.current = true; }}
          onBlur={() => {
            focused.current = false;
            const minimum = field.key === "fixedInterestYears" ? 1 : 0;
            const next = Math.max(minimum, numberValue);
            onChange(field.key, next);
            setDraft(formatNumberInput(next));
          }}
          onChange={(event) => {
            const next = event.target.value;
            if (next !== "" && !/^\d*(?:[.,]\d*)?$/.test(next)) return;
            setDraft(next);
            const parsed = Number(next.replace(",", "."));
            if (next === "" || Number.isFinite(parsed)) {
              onChange(field.key, next === "" ? 0 : parsed);
            }
          }}
          inputMode="decimal"
        />
        {field.suffix && <span className="input-suffix">{field.suffix}</span>}
      </span>
      {field.help && <small>{field.help}</small>}
    </label>
  );
}

function PropertyPlanner({ user }: { user: { name: string; email: string } }) {
  const [input, setInput] = useState<CalculatorInput>(defaultInput);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const result = useMemo(() => calculate(input), [input]);

  async function loadScenarios() {
    setError("");
    try {
      const response = await authClient.authenticatedFetch("/api/scenarios");
      if (!response.ok) throw new Error("Berechnungen konnten nicht geladen werden.");
      const payload = await response.json() as { scenarios: Scenario[] };
      setScenarios(payload.scenarios);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Laden fehlgeschlagen.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadScenarios();
  }, []);

  function setNumber(key: NumberField, value: number) {
    setMessage("");
    setInput((current) => ({ ...current, [key]: Number.isFinite(value) ? value : 0 }));
  }

  async function save() {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await authClient.authenticatedFetch(activeId ? `/api/scenarios/${activeId}` : "/api/scenarios", {
        method: activeId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input)
      });
      if (!response.ok) {
        const payload = await response.json() as { error?: string };
        throw new Error(payload.error ?? "Speichern fehlgeschlagen.");
      }
      const payload = await response.json() as { scenario: Scenario };
      setActiveId(payload.scenario.id);
      setMessage("Berechnung sicher gespeichert.");
      await loadScenarios();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Speichern fehlgeschlagen.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Diese gespeicherte Berechnung löschen?")) return;
    const response = await authClient.authenticatedFetch(`/api/scenarios/${id}`, { method: "DELETE" });
    if (!response.ok) {
      setError("Berechnung konnte nicht gelöscht werden.");
      return;
    }
    if (activeId === id) setActiveId(null);
    await loadScenarios();
  }

  function openScenario(scenario: Scenario) {
    setInput(scenario.input);
    setActiveId(scenario.id);
    setMessage(`„${scenario.input.name}“ geladen.`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function createNew() {
    setInput({ ...defaultInput, name: "Neue Immobilienplanung" });
    setActiveId(null);
    setMessage("");
  }

  const riskWarnings = [
    input.repaymentRate < 2 && "Die Anfangstilgung liegt unter 2 %. Das Zinsänderungs- und Restschuldrisiko steigt.",
    input.fixedInterestYears < 10 && "Eine Zinsbindung unter 10 Jahren kann schnell zur Anschlussfinanzierung führen.",
    result.equityShare < 20 && "Nach Kaufkosten und Renovierung verbleiben weniger als 20 % Kaufpreis-Eigenkapital.",
    result.equityAfterPurchase < 10000 && "Nach dem Kauf wäre nur eine kleine oder keine Notfallreserve vorhanden.",
    result.availableLoanRate <= 0 && "Dein gewählter Wohnkostenanteil deckt die laufenden Lasten und Bestandsraten nicht."
  ].filter((item): item is string => Boolean(item));

  async function signOut() {
    await authClient.signOut();
    window.location.assign(authClient.loginUrl());
  }

  return (
    <AppShell
      appId="property"
      appName="ImmoPlan"
      accountName={user.name}
      navigation={[
        { label: "Rechner", href: "#rechner" },
        { label: "Gespeichert", href: "#gespeichert" },
        { label: "Wissen", href: "#wissen" }
      ]}
      accountAction={<button className="shell-account-action" onClick={() => void signOut()}>Abmelden</button>}
    >
      <main className="property-page">
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow">Immobilie. Klar kalkuliert.</p>
            <h1>Finde deinen <span>tragbaren</span> Kaufpreis.</h1>
            <p>Wohnbelastung, Kredit, Eigenkapital und alle wesentlichen Kaufkosten – transparent in einer Berechnung.</p>
            <div className="hero-badges">
              <span>16 Bundesländer</span>
              <span>Mit oder ohne Makler</span>
              <span>Privat gespeichert</span>
            </div>
          </div>
          <div className="hero-house" aria-hidden="true">
            <div className="roof" /><div className="house-body"><span /><span /></div><div className="garden" />
          </div>
        </section>

        <section className="calculator-layout" id="rechner">
          <form className="input-panel" onSubmit={(event) => { event.preventDefault(); void save(); }}>
            <div className="panel-heading">
              <div><p className="eyebrow">Dein Szenario</p><h2>Rahmendaten</h2></div>
              <button className="button ghost small" type="button" onClick={createNew}>Neu</button>
            </div>
            <label className="field name-field">
              <span className="field-label">Name der Berechnung</span>
              <input maxLength={120} value={input.name} onChange={(event) => setInput({ ...input, name: event.target.value })} />
            </label>

            <div className="region-grid">
              <label className="field">
                <span className="field-label">Bundesland</span>
                <select value={input.state} onChange={(event) => setInput({ ...input, state: event.target.value as CalculatorInput["state"] })}>
                  {states.map((state) => <option key={state.name} value={state.name}>{state.name} · {percent(state.transferTax)} GrESt</option>)}
                </select>
              </label>
              <label className="field">
                <span className="field-label">Maklerregelung</span>
                <select
                  value={input.brokerMode}
                  onChange={(event) => setInput({ ...input, brokerMode: event.target.value as CalculatorInput["brokerMode"] })}
                >
                  <option value="none">Ohne Käuferprovision (0 %)</option>
                  <option value="split">Geteilt (3,57 % Käufer)</option>
                  <option value="buyer">Komplett Käufer (7,14 %)</option>
                  <option value="custom">Individueller Satz</option>
                </select>
              </label>
              {input.brokerMode === "custom" && <NumberInput field={{ key: "brokerRate", label: "Individuelle Käuferprovision", suffix: "%" }} input={input} onChange={setNumber} />}
            </div>

            {fieldSections.map((section) => (
              <section className="field-section" key={section.title}>
                <div><h3>{section.title}</h3><p>{section.description}</p></div>
                <div className="fields-grid">
                  {section.fields.map((field) => <NumberInput key={field.key} field={field} input={input} onChange={setNumber} />)}
                </div>
              </section>
            ))}

            <div className="form-footer">
              {message && <p className="status success" role="status">{message}</p>}
              {error && <p className="status error" role="alert">{error}</p>}
              <button className="button primary" type="submit" disabled={saving}>{saving ? "Speichern …" : activeId ? "Änderungen speichern" : "Berechnung speichern"}</button>
            </div>
          </form>

          <aside className="result-column" aria-live="polite">
            <section className="result-card">
              <div className="result-label"><span>Dein planbarer Maximalpreis</span><span className="live-dot">Live</span></div>
              <strong className="result-price">{money(result.maxPurchasePrice)}</strong>
              <p>inklusive aller gewählten Kaufnebenkosten und sicherheitsbereinigtem Eigenkapital</p>

              <div className="result-divider" />
              <div className="result-line"><span>Maximaler Darlehensbetrag</span><strong>{money(result.maxLoan)}</strong></div>
              <div className="result-line"><span>Monatliche Darlehensrate</span><strong>{money(result.availableLoanRate)}</strong></div>
              <div className="result-line"><span>Warm-Kosten-Grenze</span><strong>{money(result.grossHousingBudget)}</strong></div>
              <div className="result-line"><span>Eigenkapital nach Kaufkosten</span><strong>{money(result.equityAfterPurchase)}</strong></div>
              <div className="result-line"><span>Kaufkosten gesamt</span><strong>{money(result.purchaseCosts)}</strong></div>
              <div className="result-line"><span>Restschuld nach {input.fixedInterestYears} Jahren</span><strong>{money(result.remainingBalance)}</strong></div>
            </section>

            <section className="cost-card">
              <div className="card-heading"><div><p className="eyebrow">Kaufnebenkosten</p><h3>{percent(result.acquisitionRate)} vom Kaufpreis</h3></div><span className="state-pill">{input.state}</span></div>
              <div className="cost-stack">
                <div className="cost-row"><span><i className="tax" />Grunderwerbsteuer · {transferTaxFor(input.state).toLocaleString("de")} %</span><strong>{money(result.transferTax)}</strong></div>
                <div className="cost-row"><span><i className="notary" />Notar & Grundbuch</span><strong>{money(result.notary)}</strong></div>
                <div className="cost-row"><span><i className="broker" />Makler Käuferanteil</span><strong>{money(result.broker)}</strong></div>
              </div>
            </section>

            {riskWarnings.length ? (
              <section className="warning-card">
                <h3><span aria-hidden="true">!</span> Prüfpunkte vor dem Kauf</h3>
                <ul>{riskWarnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
              </section>
            ) : (
              <section className="healthy-card"><span aria-hidden="true">✓</span><div><strong>Die Hauptkennzahlen liegen im Zielkorridor.</strong><p>Das ersetzt keine individuelle Kredit- oder Immobilienprüfung.</p></div></section>
            )}

            <details className="calculation-details">
              <summary>So wird gerechnet</summary>
              <p>Maximale Kreditrate = {percent(input.housingRatio)} von {money(input.netIncome)} abzüglich {money(input.existingDebt)} Bestandsraten und {money(input.monthlyNonLoanCosts)} laufender Hauskosten.</p>
              <p>Der Kaufpreis verteilt Darlehen und geschütztes Eigenkapital gleichzeitig auf Immobilie und {percent(result.acquisitionRate)} Kaufnebenkosten. Förderungen, Steuervorteile und Wertsteigerungen werden nicht unterstellt.</p>
            </details>
            <p className="disclaimer">Planungshilfe, keine Finanz- oder Rechtsberatung. Beträge und Regeln müssen vor Unterzeichnung aktuell geprüft werden.</p>
          </aside>
        </section>

        <section className="saved-section" id="gespeichert">
          <div className="section-heading"><div><p className="eyebrow">Deine Sammlung</p><h2>Gespeicherte Berechnungen</h2></div><span>{scenarios.length} Szenarien</span></div>
          {loading ? <div className="empty-panel">Berechnungen werden geladen …</div> : scenarios.length ? (
            <div className="scenario-grid">
              {scenarios.map((scenario) => {
                const scenarioResult = calculate(scenario.input);
                return (
                  <article className={`scenario-card ${activeId === scenario.id ? "active" : ""}`} key={scenario.id}>
                    <button className="scenario-main" onClick={() => openScenario(scenario)}>
                      <span className="scenario-icon" aria-hidden="true">⌂</span>
                      <span><strong>{scenario.input.name}</strong><small>{scenario.input.state} · {new Date(scenario.updatedAt).toLocaleDateString("de-DE")}</small></span>
                      <b>{money(scenarioResult.maxPurchasePrice)}</b>
                    </button>
                    <button className="delete-button" aria-label={`${scenario.input.name} löschen`} onClick={() => void remove(scenario.id)}>×</button>
                  </article>
                );
              })}
            </div>
          ) : <div className="empty-panel"><strong>Noch keine Berechnung gespeichert.</strong><span>Speichere Varianten mit unterschiedlichen Zinsen, Eigenmitteln oder Bundesländern.</span></div>}
        </section>

        <section className="knowledge-section" id="wissen">
          <div className="knowledge-intro">
            <p className="eyebrow">Wissen & Orientierung</p>
            <h2>Gute Entscheidungen brauchen mehr als eine Zahl.</h2>
            <p>Diese Fragen fokussieren die Regeln, die beim Hauskauf die größten Kosten- und Risikounterschiede verursachen.</p>
          </div>
          <div className="knowledge-grid">
            {knowledge.map((item) => (
              <details className="faq-card" key={item.question}>
                <summary><span className="faq-category">{item.category}</span>{item.question}<span className="faq-plus" aria-hidden="true">＋</span></summary>
                <p>{item.answer}</p>
                <a href={item.source} target="_blank" rel="noreferrer">Quelle: {item.sourceLabel} ↗</a>
              </details>
            ))}
          </div>
        </section>

        <section className="sources-section">
          <div><p className="eyebrow">Quellen & Stand</p><h2>Nachvollziehbare Grundlagen</h2><p>Recherche- und Datenstand: 29. Dezember 2026. Steuer- und Fördersätze können sich ändern; steuerliche Details stammen aus Landesrecht und amtlichen Websites.</p></div>
          <div className="source-list">{researchSources.map((source) => <a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.label} ↗</a>)}</div>
        </section>

        <footer className="page-footer"><span>Privat in deinem IMANTAS-Konto gespeichert.</span><span>{user.email}</span></footer>
      </main>
    </AppShell>
  );
}

export function App() {
  const { session, pending, error } = useSession();

  useEffect(() => {
    if (!pending && !session && !error) window.location.replace(authClient.loginUrl());
  }, [pending, session, error]);

  if (pending || (!session && !error)) return <main className="app-loading"><div className="spinner" /><p>IMANTAS-Konto wird geprüft …</p></main>;
  if (error) return (
    <main className="app-loading">
      <p>Das IMANTAS-Konto konnte nicht geprüft werden.</p>
      <button className="button secondary" onClick={() => window.location.reload()}>Erneut versuchen</button>
    </main>
  );
  if (!session) return <main className="app-loading">Weiterleitung zur Anmeldung …</main>;
  return <PropertyPlanner user={session.user} />;
}
