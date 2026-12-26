import Image from "next/image";
import Link from "next/link";
import "./access.css";

// Moldura das telas de acesso: fundo escuro com luz laranja, uma frase e o formulário.
export function AccessShell({ title, highlight, text, children, footer, screen = false }) {
  return (
    <main className="acesso">
      <div className="acesso__luzes" aria-hidden="true" />
      <div className="acesso__miolo">
        <section className="acesso__fala">
          <Link href="/" className="acesso__marca"><Image src="/nexawi-clinicas.png" alt="NexaWi Clínicas" width={188} height={94} priority /></Link>
          <h1>{title} <span>{highlight}</span></h1>
          {text ? <p>{text}</p> : null}
          {screen ? (
            <div className="acesso__celular" aria-hidden="true">
              <div><Image src="/marketing/teste-gratis2/ag1.webp" alt="" width={412} height={860} /></div>
              <p>Novo horário na agenda<small>Juliana, sexta às 14:00</small></p>
            </div>
          ) : null}
        </section>
        <section className="acesso__lado">
          <div className="acesso__ficha">{children}</div>
          {footer ? <div className="acesso__pe">{footer}</div> : null}
        </section>
      </div>
    </main>
  );
}
