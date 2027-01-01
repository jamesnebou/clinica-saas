"use client";

import Image from "next/image";
import { Check } from "lucide-react";
import { trackMarketingEvent } from "@/components/marketing/conversion-tracker";
import { useAudienceChoice } from "../teste-gratis/audience";
import { PROFESSIONS } from "./professions.mjs";

const HOURS = ["09:00", "10:30", "14:00", "16:00"];
const PEOPLE = ["Marina", "Carlos", "Juliana", "Paulo"];

// A pessoa toca na profissão e vê um dia parecido com o dela. A escolha segue com o formulário.
export function ProfessionPicker() {
  const { audience, setId } = useAudienceChoice();
  function choose(id) {
    setId(id);
    trackMarketingEvent("cta_click", { location: "profissoes_escolha", segment: id });
  }
  return (
    <div className="escolha">
      <div role="group" aria-label="Qual é a sua profissão?" className="escolha__lista">
        {PROFESSIONS.map((item) => <button key={item.id} type="button" aria-pressed={audience.id === item.id} onClick={() => choose(item.id)}>{item.label}</button>)}
      </div>
      <div key={audience.id} className="escolha__dia" aria-live="polite">
        {audience.id === "outra" ? null : <Image src={`/marketing/profissoes/${audience.id}.webp`} width={480} height={640} alt="" unoptimized />}
        <div className="escolha__agenda">
          <h3>{audience.label}</h3>
          <ul>{audience.day.map((service, index) => <li key={index} style={{ "--n": index }}><time>{HOURS[index]}</time><p><b>{service}</b>{PEOPLE[index]}</p><Check size={18} strokeWidth={3} aria-hidden="true" /></li>)}</ul>
          <p className="escolha__uso">{audience.use}</p>
          <small>Exemplo de um dia, com nomes inventados.</small>
        </div>
      </div>
    </div>
  );
}
