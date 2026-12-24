"use client";

export default function GlobalError({ reset }) {
  return (
    <html lang="pt-BR">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#f7f7f4", color: "#171717" }}>
        <main role="alert" style={{ maxWidth: 480, margin: "0 auto", padding: "20vh 20px", textAlign: "center" }}>
          <h1 style={{ fontSize: 24 }}>Não foi possível carregar a página</h1>
          <p style={{ lineHeight: 1.6 }}>Pode ser uma instabilidade momentânea. Aguarde alguns segundos e tente novamente.</p>
          <button type="button" onClick={reset} style={{ minHeight: 44, padding: "0 20px", borderRadius: 8, border: 0, background: "#171717", color: "#fff", fontWeight: 700 }}>Tentar novamente</button>
        </main>
      </body>
    </html>
  );
}
