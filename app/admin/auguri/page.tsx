"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { isSessionExpired, readSessionTimes } from "../sessionTimeout";
import "../../area-soci/soci.css";

type Preview = { recipient: string; subject: string; html: string; configured: boolean; delivery: { status: string } | null };
export default function ChristmasTest() {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const sending = useRef(false);
  const api = useCallback(async (method: "GET" | "POST") => {
    let saved;
    try { saved = JSON.parse(localStorage.getItem("insieme_oltre_admin_session") || "null"); } catch { saved = null; }
    if (!saved?.access_token || isSessionExpired(readSessionTimes()) || typeof saved.expires_at !== "number" || saved.expires_at * 1000 <= Date.now())
      throw new Error("Accedi nuovamente al gestionale e torna su questa pagina.");
    const response = await fetch("/api/associazione/auguri", { method, cache: "no-store",
      headers: { Authorization: `Bearer ${saved.access_token}`, "Content-Type": "application/json" },
      ...(method === "POST" ? { body: JSON.stringify({ action: "send_test", confirm_recipient: preview?.recipient }) } : {}),
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || "Operazione non riuscita.");
    return body;
  }, [preview?.recipient]);
  useEffect(() => { void api("GET").then(setPreview).catch(e => setMessage(e.message)); }, [api]);
  const send = async () => {
    if (sending.current || !confirmed) return;
    sending.current = true; setBusy(true); setMessage("");
    try {
      await api("POST");
      setMessage("Prova accettata da Brevo per Luca. Controlla la casella e la cartella Posta indesiderata.");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Esito da verificare."); }
    finally {
      try { setPreview(await api("GET")); } catch { /* Nessun reinvio automatico. */ }
      setBusy(false); // Il blocco locale resta attivo anche se il readback fallisce.
    }
  };
  return <main className="soci-wrap" style={{ maxWidth: 1000, margin: "40px auto", padding: 24 }}>
    <Link href="/admin">← Torna al gestionale</Link>
    <h1>Auguri di Natale</h1>
    <p>Anteprima della cartolina con il logo originale e un albero di luce dorata.</p>
    {message && <p role="status">{message}</p>}
    {preview && <>
      <p><strong>Destinatario della prova:</strong> {preview.recipient}</p>
      <p><strong>Oggetto:</strong> {preview.subject}</p>
      <p>Stato: {preview.delivery?.status === "accepted" ? "Accettata da Brevo" : preview.delivery?.status ?? "Nessuna prova prenotata"}.</p>
      <iframe title="Anteprima email di auguri" sandbox="" srcDoc={preview.html} style={{ width: "100%", height: 1100, border: "1px solid #d5ddd9", background: "#edf0f2" }} />
      {preview.delivery?.status === "queued" && <div style={{ padding: "24px 0" }}>
        <label><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} /> Confermo l’invio di prova soltanto a {preview.recipient}.</label>
        <p><button disabled={busy || !confirmed || !preview.configured} onClick={() => void send()}>{busy ? "Invio in corso…" : "Invia la prova a Luca"}</button></p>
      </div>}
      <p>L’invio ai sostenitori non è attivo. Questa prova non registra ricevute o movimenti contabili.</p>
    </>}
  </main>;
}
