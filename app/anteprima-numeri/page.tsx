"use client";

import { useState } from "react";

export default function AnteprimaNumeri() {
  const [numero, setNumero] = useState<number | null>(null);
  return (
    <main style={{ maxWidth: 850, margin: "3rem auto", padding: "0 1.25rem", fontFamily: "sans-serif", color: "#263b30" }}>
      <p>INSIEME OLTRE · ANTEPRIMA</p>
      <h1>Un numero per andare oltre</h1>
      <p>Premio: un panettone. Quota prevista: 1 €. Numero vincente proposto: primo estratto sulla ruota di Napoli il 22 dicembre.</p>
      <p><strong>Simulazione:</strong> i numeri non vengono prenotati, non si raccolgono pagamenti e non vengono inviate email.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(52px, 1fr))", gap: 8 }}>
        {Array.from({ length: 90 }, (_, i) => i + 1).map(n => (
          <button key={n} type="button" aria-pressed={numero === n} onClick={() => setNumero(n)} style={{ padding: 12, border: "1px solid #9bb19f", borderRadius: 8, background: numero === n ? "#355e47" : "#f4f7f1", color: numero === n ? "white" : "#263b30", cursor: "pointer" }}>{n}</button>
        ))}
      </div>
      {numero !== null && <section style={{ marginTop: 24 }} aria-live="polite">
        <h2>Numero {numero}</h2>
        <p>Anteprima dei dati richiesti:</p>
        <form onSubmit={e => e.preventDefault()} style={{ display: "grid", gap: 12, maxWidth: 420 }}>
          <label>Nome <input name="nome" disabled /></label>
          <label>Cognome <input name="cognome" disabled /></label>
          <label>Email <input name="email" type="email" disabled /></label>
          <button type="button" disabled>Prenotazione non attiva</button>
        </form>
      </section>}
    </main>
  );
}
