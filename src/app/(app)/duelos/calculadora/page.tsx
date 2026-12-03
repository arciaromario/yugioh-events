import { DuelManager } from "../gestor/DuelManager";

export const metadata = { title: "Calculadora libre" };

/** Calculadora de LP sin duelo (RF-111): no cuenta para el Elo ni se guarda en el historial. */
export default function FreeCalculatorPage() {
  return <DuelManager duel={null} session={null} initialEvents={[]} />;
}
