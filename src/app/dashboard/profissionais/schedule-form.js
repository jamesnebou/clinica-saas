import { Field, SubmitButton } from "@/components/app-shell/ui";
import { MAX_ABSENCES } from "@/lib/clinic/booking-rules";
import { normalizeSchedule } from "@/lib/clinic/schedule";
import { saveProfessionalScheduleAction } from "./actions";

const WEEK_DAYS = [["1", "Segunda"], ["2", "Terça"], ["3", "Quarta"], ["4", "Quinta"], ["5", "Sexta"], ["6", "Sábado"], ["0", "Domingo"]];

export function ProfessionalScheduleForm({ professional, config, procedures, proceduresLabel, clinicSchedule }) {
  const base = config.expediente_proprio || Object.keys(config.dias_config).length
    ? normalizeSchedule({ dias: [], dias_config: config.dias_config })
    : normalizeSchedule(clinicSchedule || {});
  const absenceRows = Math.min(MAX_ABSENCES, config.ausencias.length + 3);

  return <form action={saveProfessionalScheduleAction} className="mt-4 space-y-6">
    <input type="hidden" name="id" value={professional.id} />
    <fieldset>
      <legend className="text-sm font-bold text-neutral-900">{proceduresLabel} que realiza</legend>
      <p className="mt-1 text-xs leading-5 text-neutral-500">Deixe tudo desmarcado se {professional.nome} realiza todos.</p>
      <div className="mt-3 grid max-h-56 gap-2 overflow-y-auto sm:grid-cols-2">
        {procedures.map((item) => <label key={item.id} className="flex items-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-700">
          <input type="checkbox" name="procedimentos" value={item.id} defaultChecked={config.procedimentos.includes(item.id)} /> {item.nome}
        </label>)}
        {!procedures.length ? <p className="text-sm text-neutral-500">Nenhum item ativo cadastrado.</p> : null}
      </div>
    </fieldset>

    <fieldset>
      <legend className="text-sm font-bold text-neutral-900">Horário de atendimento</legend>
      <label className="mt-2 flex items-center gap-2 text-sm font-semibold text-neutral-800">
        <input type="checkbox" name="expediente_proprio" defaultChecked={config.expediente_proprio} /> Usar horário próprio
      </label>
      <p className="mt-1 text-xs leading-5 text-neutral-500">Desligado, vale o expediente do negócio. Ligado, vale a tabela abaixo, sempre dentro do expediente do negócio.</p>
      <div className="mt-3 grid gap-2">
        {WEEK_DAYS.map(([value, label]) => {
          const day = base.dias_config[value];
          const [first = {}, second = {}] = day.periodos;
          return <div key={value} className="grid gap-2 rounded-lg border border-neutral-200 bg-white p-3 grid-cols-2 sm:grid-cols-[repeat(auto-fit,minmax(110px,1fr))] sm:items-end">
            <label className="inline-flex items-center gap-2 text-sm font-bold text-neutral-800 col-span-2 sm:col-span-1 sm:pb-3"><input type="checkbox" name={`exp_${value}_ativo`} defaultChecked={day.ativo} /> {label}</label>
            <Field label="Início" name={`exp_${value}_inicio_1`} type="time" defaultValue={first.inicio || ""} />
            <Field label="Fim" name={`exp_${value}_fim_1`} type="time" defaultValue={first.fim || ""} />
            <Field label="Retorno" name={`exp_${value}_inicio_2`} type="time" defaultValue={second.inicio || ""} />
            <Field label="Fim" name={`exp_${value}_fim_2`} type="time" defaultValue={second.fim || ""} />
          </div>;
        })}
      </div>
    </fieldset>

    <fieldset>
      <legend className="text-sm font-bold text-neutral-900">Folgas e férias</legend>
      <p className="mt-1 text-xs leading-5 text-neutral-500">Para um único dia, preencha só o início. Para remover, apague as datas e salve. O motivo não aparece no site.</p>
      <div className="mt-3 grid gap-2">
        {Array.from({ length: absenceRows }, (_, index) => {
          const item = config.ausencias[index] || {};
          return <div key={`${index}-${item.inicio || "novo"}`} className="grid gap-2 rounded-lg border border-neutral-200 bg-white p-3 sm:grid-cols-[repeat(auto-fit,minmax(165px,1fr))]">
            <Field label="Início" name={`ausencia_${index}_inicio`} type="date" defaultValue={item.inicio || ""} />
            <Field label="Fim" name={`ausencia_${index}_fim`} type="date" defaultValue={item.fim || ""} />
            <Field label="Motivo (opcional)" name={`ausencia_${index}_motivo`} placeholder="Ex.: férias, folga, congresso" defaultValue={item.motivo || ""} />
          </div>;
        })}
      </div>
    </fieldset>
    <SubmitButton>Salvar agenda e procedimentos</SubmitButton>
  </form>;
}
