"use client";

import { Download, X } from "lucide-react";
import { useRef, useSyncExternalStore } from "react";

// O navegador oferece a instalação antes de o React carregar; este trecho guarda a oferta.
const CAPTURE = `window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__nexawiInstall=e;window.dispatchEvent(new Event("nexawi:install"))});window.addEventListener("appinstalled",function(){window.__nexawiInstall=null;window.dispatchEvent(new Event("nexawi:install"))})`;

export function InstallCapture() {
  return <script dangerouslySetInnerHTML={{ __html: CAPTURE }} />;
}

export const isAppleMobile = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isInstalled = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

function subscribe(update) {
  window.addEventListener("nexawi:install", update);
  return () => window.removeEventListener("nexawi:install", update);
}

function installMode() {
  if (isInstalled()) return "none";
  if (window.__nexawiInstall) return "prompt";
  if (isAppleMobile()) return "apple";
  // O Android nem sempre oferece a instalação; aí o botão ensina o caminho pelo menu.
  return /android/i.test(navigator.userAgent) ? "android" : "none";
}

export function InstallApp({ className = "" }) {
  const mode = useSyncExternalStore(subscribe, installMode, () => "none");
  const steps = useRef(null);
  if (mode === "none") return null;

  async function install() {
    if (mode !== "prompt") { steps.current?.showModal(); return; }
    const offer = window.__nexawiInstall;
    window.__nexawiInstall = null;
    await offer.prompt();
    await offer.userChoice.catch(() => null);
    window.dispatchEvent(new Event("nexawi:install"));
  }

  return (
    <>
      <button type="button" onClick={install} className={className}><Download size={17} aria-hidden="true" />Instalar como app</button>
      {mode !== "prompt" ? (
        <dialog ref={steps} aria-labelledby="instalar-titulo" className="m-auto w-[min(24rem,calc(100vw-2rem))] rounded-2xl bg-white p-6 text-neutral-950 backdrop:bg-black/55">
          <div className="flex items-start justify-between gap-4">
            <h2 id="instalar-titulo" className="text-xl font-black">{mode === "apple" ? "Colocar na tela do iPhone ou iPad" : "Colocar na tela do celular"}</h2>
            <button type="button" onClick={() => steps.current?.close()} aria-label="Fechar" className="-mr-2 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-neutral-100"><X size={20} /></button>
          </div>
          <ol className="mt-4 list-decimal space-y-3 pl-5 text-base leading-7">
            {mode === "apple" ? <>
              <li>Toque em <strong>Compartilhar</strong>, o quadrado com a seta para cima.</li>
              <li>Escolha <strong>Adicionar à Tela de Início</strong>.</li>
              <li>Toque em <strong>Adicionar</strong> e abra pelo ícone novo.</li>
            </> : <>
              <li>No Chrome, toque nos <strong>três pontinhos</strong>, no alto da tela.</li>
              <li>Escolha <strong>Instalar app</strong> ou <strong>Adicionar à tela inicial</strong>.</li>
              <li>Confirme e abra pelo ícone novo.</li>
            </>}
          </ol>
        </dialog>
      ) : null}
    </>
  );
}
