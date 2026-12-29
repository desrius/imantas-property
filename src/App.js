import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { AppShell } from "@desrius/app-shell";
import { useEffect, useMemo, useState } from "react";
import { authClient, useSession } from "./auth";
import { calculate, defaultInput, money, percent, states, transferTaxFor } from "./calculator";
import { knowledge, researchSources } from "./knowledge";
const fieldSections = [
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
function NumberInput({ field, input, onChange }) {
    return (_jsxs("label", { className: "field", children: [_jsx("span", { className: "field-label", children: field.label }), _jsxs("span", { className: "input-wrap", children: [_jsx("input", { type: "number", min: field.key === "fixedInterestYears" ? 1 : 0, step: field.step ?? 1, value: input[field.key], onChange: (event) => onChange(field.key, Number(event.target.value)), inputMode: "decimal" }), field.suffix && _jsx("span", { className: "input-suffix", children: field.suffix })] }), field.help && _jsx("small", { children: field.help })] }));
}
function PropertyPlanner({ user }) {
    const [input, setInput] = useState(defaultInput);
    const [scenarios, setScenarios] = useState([]);
    const [activeId, setActiveId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const result = useMemo(() => calculate(input), [input]);
    async function loadScenarios() {
        setError("");
        try {
            const response = await authClient.authenticatedFetch("/api/scenarios");
            if (!response.ok)
                throw new Error("Berechnungen konnten nicht geladen werden.");
            const payload = await response.json();
            setScenarios(payload.scenarios);
        }
        catch (loadError) {
            setError(loadError instanceof Error ? loadError.message : "Laden fehlgeschlagen.");
        }
        finally {
            setLoading(false);
        }
    }
    useEffect(() => {
        void loadScenarios();
    }, []);
    function setNumber(key, value) {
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
                const payload = await response.json();
                throw new Error(payload.error ?? "Speichern fehlgeschlagen.");
            }
            const payload = await response.json();
            setActiveId(payload.scenario.id);
            setMessage("Berechnung sicher gespeichert.");
            await loadScenarios();
        }
        catch (saveError) {
            setError(saveError instanceof Error ? saveError.message : "Speichern fehlgeschlagen.");
        }
        finally {
            setSaving(false);
        }
    }
    async function remove(id) {
        if (!window.confirm("Diese gespeicherte Berechnung löschen?"))
            return;
        const response = await authClient.authenticatedFetch(`/api/scenarios/${id}`, { method: "DELETE" });
        if (!response.ok) {
            setError("Berechnung konnte nicht gelöscht werden.");
            return;
        }
        if (activeId === id)
            setActiveId(null);
        await loadScenarios();
    }
    function openScenario(scenario) {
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
    ].filter((item) => Boolean(item));
    async function signOut() {
        await authClient.signOut();
        window.location.assign(authClient.loginUrl());
    }
    return (_jsx(AppShell, { appId: "property", appName: "ImmoPlan", accountName: user.name, navigation: [
            { label: "Rechner", href: "#rechner" },
            { label: "Gespeichert", href: "#gespeichert" },
            { label: "Wissen", href: "#wissen" }
        ], accountAction: _jsx("button", { className: "shell-account-action", onClick: () => void signOut(), children: "Abmelden" }), children: _jsxs("main", { className: "property-page", children: [_jsxs("section", { className: "hero", children: [_jsxs("div", { className: "hero-copy", children: [_jsx("p", { className: "eyebrow", children: "Immobilie. Klar kalkuliert." }), _jsxs("h1", { children: ["Finde deinen ", _jsx("span", { children: "tragbaren" }), " Kaufpreis."] }), _jsx("p", { children: "Wohnbelastung, Kredit, Eigenkapital und alle wesentlichen Kaufkosten \u2013 transparent in einer Berechnung." }), _jsxs("div", { className: "hero-badges", children: [_jsx("span", { children: "16 Bundesl\u00E4nder" }), _jsx("span", { children: "Mit oder ohne Makler" }), _jsx("span", { children: "Privat gespeichert" })] })] }), _jsxs("div", { className: "hero-house", "aria-hidden": "true", children: [_jsx("div", { className: "roof" }), _jsxs("div", { className: "house-body", children: [_jsx("span", {}), _jsx("span", {})] }), _jsx("div", { className: "garden" })] })] }), _jsxs("section", { className: "calculator-layout", id: "rechner", children: [_jsxs("form", { className: "input-panel", onSubmit: (event) => { event.preventDefault(); void save(); }, children: [_jsxs("div", { className: "panel-heading", children: [_jsxs("div", { children: [_jsx("p", { className: "eyebrow", children: "Dein Szenario" }), _jsx("h2", { children: "Rahmendaten" })] }), _jsx("button", { className: "button ghost small", type: "button", onClick: createNew, children: "Neu" })] }), _jsxs("label", { className: "field name-field", children: [_jsx("span", { className: "field-label", children: "Name der Berechnung" }), _jsx("input", { maxLength: 120, value: input.name, onChange: (event) => setInput({ ...input, name: event.target.value }) })] }), _jsxs("div", { className: "region-grid", children: [_jsxs("label", { className: "field", children: [_jsx("span", { className: "field-label", children: "Bundesland" }), _jsx("select", { value: input.state, onChange: (event) => setInput({ ...input, state: event.target.value }), children: states.map((state) => _jsxs("option", { value: state.name, children: [state.name, " \u00B7 ", percent(state.transferTax), " GrESt"] }, state.name)) })] }), _jsxs("label", { className: "field", children: [_jsx("span", { className: "field-label", children: "Maklerregelung" }), _jsxs("select", { value: input.brokerMode, onChange: (event) => setInput({ ...input, brokerMode: event.target.value }), children: [_jsx("option", { value: "none", children: "Ohne K\u00E4uferprovision (0 %)" }), _jsx("option", { value: "split", children: "Geteilt (3,57 % K\u00E4ufer)" }), _jsx("option", { value: "buyer", children: "Komplett K\u00E4ufer (7,14 %)" }), _jsx("option", { value: "custom", children: "Individueller Satz" })] })] }), input.brokerMode === "custom" && _jsx(NumberInput, { field: { key: "brokerRate", label: "Individuelle Käuferprovision", suffix: "%" }, input: input, onChange: setNumber })] }), fieldSections.map((section) => (_jsxs("section", { className: "field-section", children: [_jsxs("div", { children: [_jsx("h3", { children: section.title }), _jsx("p", { children: section.description })] }), _jsx("div", { className: "fields-grid", children: section.fields.map((field) => _jsx(NumberInput, { field: field, input: input, onChange: setNumber }, field.key)) })] }, section.title))), _jsxs("div", { className: "form-footer", children: [message && _jsx("p", { className: "status success", role: "status", children: message }), error && _jsx("p", { className: "status error", role: "alert", children: error }), _jsx("button", { className: "button primary", type: "submit", disabled: saving, children: saving ? "Speichern …" : activeId ? "Änderungen speichern" : "Berechnung speichern" })] })] }), _jsxs("aside", { className: "result-column", "aria-live": "polite", children: [_jsxs("section", { className: "result-card", children: [_jsxs("div", { className: "result-label", children: [_jsx("span", { children: "Dein planbarer Maximalpreis" }), _jsx("span", { className: "live-dot", children: "Live" })] }), _jsx("strong", { className: "result-price", children: money(result.maxPurchasePrice) }), _jsx("p", { children: "inklusive aller gew\u00E4hlten Kaufnebenkosten und sicherheitsbereinigtem Eigenkapital" }), _jsx("div", { className: "result-divider" }), _jsxs("div", { className: "result-line", children: [_jsx("span", { children: "Maximaler Darlehensbetrag" }), _jsx("strong", { children: money(result.maxLoan) })] }), _jsxs("div", { className: "result-line", children: [_jsx("span", { children: "Monatliche Darlehensrate" }), _jsx("strong", { children: money(result.availableLoanRate) })] }), _jsxs("div", { className: "result-line", children: [_jsx("span", { children: "Warm-Kosten-Grenze" }), _jsx("strong", { children: money(result.grossHousingBudget) })] }), _jsxs("div", { className: "result-line", children: [_jsx("span", { children: "Eigenkapital nach Kaufkosten" }), _jsx("strong", { children: money(result.equityAfterPurchase) })] }), _jsxs("div", { className: "result-line", children: [_jsx("span", { children: "Kaufkosten gesamt" }), _jsx("strong", { children: money(result.purchaseCosts) })] }), _jsxs("div", { className: "result-line", children: [_jsxs("span", { children: ["Restschuld nach ", input.fixedInterestYears, " Jahren"] }), _jsx("strong", { children: money(result.remainingBalance) })] })] }), _jsxs("section", { className: "cost-card", children: [_jsxs("div", { className: "card-heading", children: [_jsxs("div", { children: [_jsx("p", { className: "eyebrow", children: "Kaufnebenkosten" }), _jsxs("h3", { children: [percent(result.acquisitionRate), " vom Kaufpreis"] })] }), _jsx("span", { className: "state-pill", children: input.state })] }), _jsxs("div", { className: "cost-stack", children: [_jsxs("div", { className: "cost-row", children: [_jsxs("span", { children: [_jsx("i", { className: "tax" }), "Grunderwerbsteuer \u00B7 ", transferTaxFor(input.state).toLocaleString("de"), " %"] }), _jsx("strong", { children: money(result.transferTax) })] }), _jsxs("div", { className: "cost-row", children: [_jsxs("span", { children: [_jsx("i", { className: "notary" }), "Notar & Grundbuch"] }), _jsx("strong", { children: money(result.notary) })] }), _jsxs("div", { className: "cost-row", children: [_jsxs("span", { children: [_jsx("i", { className: "broker" }), "Makler K\u00E4uferanteil"] }), _jsx("strong", { children: money(result.broker) })] })] })] }), riskWarnings.length ? (_jsxs("section", { className: "warning-card", children: [_jsxs("h3", { children: [_jsx("span", { "aria-hidden": "true", children: "!" }), " Pr\u00FCfpunkte vor dem Kauf"] }), _jsx("ul", { children: riskWarnings.map((warning) => _jsx("li", { children: warning }, warning)) })] })) : (_jsxs("section", { className: "healthy-card", children: [_jsx("span", { "aria-hidden": "true", children: "\u2713" }), _jsxs("div", { children: [_jsx("strong", { children: "Die Hauptkennzahlen liegen im Zielkorridor." }), _jsx("p", { children: "Das ersetzt keine individuelle Kredit- oder Immobilienpr\u00FCfung." })] })] })), _jsxs("details", { className: "calculation-details", children: [_jsx("summary", { children: "So wird gerechnet" }), _jsxs("p", { children: ["Maximale Kreditrate = ", percent(input.housingRatio), " von ", money(input.netIncome), " abz\u00FCglich ", money(input.existingDebt), " Bestandsraten und ", money(input.monthlyNonLoanCosts), " laufender Hauskosten."] }), _jsxs("p", { children: ["Der Kaufpreis verteilt Darlehen und gesch\u00FCtztes Eigenkapital gleichzeitig auf Immobilie und ", percent(result.acquisitionRate), " Kaufnebenkosten. F\u00F6rderungen, Steuervorteile und Wertsteigerungen werden nicht unterstellt."] })] }), _jsx("p", { className: "disclaimer", children: "Planungshilfe, keine Finanz- oder Rechtsberatung. Betr\u00E4ge und Regeln m\u00FCssen vor Unterzeichnung aktuell gepr\u00FCft werden." })] })] }), _jsxs("section", { className: "saved-section", id: "gespeichert", children: [_jsxs("div", { className: "section-heading", children: [_jsxs("div", { children: [_jsx("p", { className: "eyebrow", children: "Deine Sammlung" }), _jsx("h2", { children: "Gespeicherte Berechnungen" })] }), _jsxs("span", { children: [scenarios.length, " Szenarien"] })] }), loading ? _jsx("div", { className: "empty-panel", children: "Berechnungen werden geladen \u2026" }) : scenarios.length ? (_jsx("div", { className: "scenario-grid", children: scenarios.map((scenario) => {
                                const scenarioResult = calculate(scenario.input);
                                return (_jsxs("article", { className: `scenario-card ${activeId === scenario.id ? "active" : ""}`, children: [_jsxs("button", { className: "scenario-main", onClick: () => openScenario(scenario), children: [_jsx("span", { className: "scenario-icon", "aria-hidden": "true", children: "\u2302" }), _jsxs("span", { children: [_jsx("strong", { children: scenario.input.name }), _jsxs("small", { children: [scenario.input.state, " \u00B7 ", new Date(scenario.updatedAt).toLocaleDateString("de-DE")] })] }), _jsx("b", { children: money(scenarioResult.maxPurchasePrice) })] }), _jsx("button", { className: "delete-button", "aria-label": `${scenario.input.name} löschen`, onClick: () => void remove(scenario.id), children: "\u00D7" })] }, scenario.id));
                            }) })) : _jsxs("div", { className: "empty-panel", children: [_jsx("strong", { children: "Noch keine Berechnung gespeichert." }), _jsx("span", { children: "Speichere Varianten mit unterschiedlichen Zinsen, Eigenmitteln oder Bundesl\u00E4ndern." })] })] }), _jsxs("section", { className: "knowledge-section", id: "wissen", children: [_jsxs("div", { className: "knowledge-intro", children: [_jsx("p", { className: "eyebrow", children: "Wissen & Orientierung" }), _jsx("h2", { children: "Gute Entscheidungen brauchen mehr als eine Zahl." }), _jsx("p", { children: "Diese Fragen fokussieren die Regeln, die beim Hauskauf die gr\u00F6\u00DFten Kosten- und Risikounterschiede verursachen." })] }), _jsx("div", { className: "knowledge-grid", children: knowledge.map((item) => (_jsxs("details", { className: "faq-card", children: [_jsxs("summary", { children: [_jsx("span", { className: "faq-category", children: item.category }), item.question, _jsx("span", { className: "faq-plus", "aria-hidden": "true", children: "\uFF0B" })] }), _jsx("p", { children: item.answer }), _jsxs("a", { href: item.source, target: "_blank", rel: "noreferrer", children: ["Quelle: ", item.sourceLabel, " \u2197"] })] }, item.question))) })] }), _jsxs("section", { className: "sources-section", children: [_jsxs("div", { children: [_jsx("p", { className: "eyebrow", children: "Quellen & Stand" }), _jsx("h2", { children: "Nachvollziehbare Grundlagen" }), _jsx("p", { children: "Recherche- und Datenstand: 29. Dezember 2026. Steuer- und F\u00F6rders\u00E4tze k\u00F6nnen sich \u00E4ndern; steuerliche Details stammen aus Landesrecht und amtlichen Websites." })] }), _jsx("div", { className: "source-list", children: researchSources.map((source) => _jsxs("a", { href: source.url, target: "_blank", rel: "noreferrer", children: [source.label, " \u2197"] }, source.url)) })] }), _jsxs("footer", { className: "page-footer", children: [_jsx("span", { children: "Privat in deinem IMANTAS-Konto gespeichert." }), _jsx("span", { children: user.email })] })] }) }));
}
export function App() {
    const { session, pending, error } = useSession();
    useEffect(() => {
        if (!pending && !session && !error)
            window.location.replace(authClient.loginUrl());
    }, [pending, session, error]);
    if (pending || (!session && !error))
        return _jsxs("main", { className: "app-loading", children: [_jsx("div", { className: "spinner" }), _jsx("p", { children: "IMANTAS-Konto wird gepr\u00FCft \u2026" })] });
    if (error)
        return (_jsxs("main", { className: "app-loading", children: [_jsx("p", { children: "Das IMANTAS-Konto konnte nicht gepr\u00FCft werden." }), _jsx("button", { className: "button secondary", onClick: () => window.location.reload(), children: "Erneut versuchen" })] }));
    if (!session)
        return _jsx("main", { className: "app-loading", children: "Weiterleitung zur Anmeldung \u2026" });
    return _jsx(PropertyPlanner, { user: session.user });
}
