// src/validade-lifecycle/calculo/calculo.ts
// CÁLCULO PURO - Sem banco, sem controller, sem side-effect.
// Depende SÓ da Camada 4 para saber o que é "hoje".
// Se o resultado estiver errado aqui, vai estar errado em todo lugar.
// Por isso a gente testa ele isolado.

import { subDays, format, startOfDay, parseISO, isBefore, isAfter, isEqual } from 'date-fns';
import { normalizarDataValidade, calcularDiasRestantes, obterHojeBrasilia} from '../tempo/tempo.js'
import { StatusValidade } from '../../types/status.type.js'; 
import { IValidade } from '../../types/validade.types.js';

/**
 * Calcula o status que um registro DEVERIA ter,
 * com base na data e no alerta, usando o "hoje" da Camada 4.
 *
 * Regras congeladas:
 * - Menor que 0 = vencido
 * -Zero = alerta, é o vence hoje
 * - 0 < diasRestantes <= dias_antecedencia -> alerta
 * - diasRestantes > dias_antecedencia -> espera
 *
 * Essa função NÃO sabe o que é "encerrado".
 * Encerrado é decisão da Camada 3, não cálculo.
 * Por isso ela nunca retorna "encerrado".
 */
export function calcularStatusValidade(
  data_iso: string,
  dias_antecedencia: number
): Exclude<StatusValidade, 'encerrado'> {
  const diasRestantes = calcularDiasRestantes(data_iso);

  if (diasRestantes < 0) {
    return 'vencido';
  }

  if (diasRestantes <= dias_antecedencia) {
    return 'alerta';
  }

  return 'espera';
};

// RF-19: data_inicio_alerta = data_validade - dias_alerta
export function calcularDataInicioAlerta(dataIso: string, diasAntecedencia: number): string {
  const hoje = obterHojeBrasilia();
  const dataValidade = startOfDay(parseISO(dataIso));
  const inicioTeorico = subDays(dataValidade, diasAntecedencia);
  // RF-19: Retorna no mesmo formato YYYY-MM-DD do data_iso, sem converter para UTC
   const inicioEfetivo = isBefore(inicioTeorico, hoje) ? hoje : inicioTeorico;
  return format(inicioEfetivo, 'yyyy-MM-dd');
};


/**
 * Helper para a Camada 3: dado um status salvo e o status calculado,
 * diz se precisa transicionar por tempo.
 * 
 * Regras congeladas:
 * - espera -> alerta : precisa, se o cálculo disser alerta
 * - alerta -> vencido : precisa, se o cálculo disser vencido
 * - espera -> vencido : precisa, mas em 2 passos (passa por alerta primeiro)
 * - Qualquer outro caso: não precisa (ou é proibido)
 */
export function precisaTransicionarPorTempo(
  statusSalvo: StatusValidade,
  statusCalculado: Exclude<StatusValidade, 'encerrado'>
): boolean {
  if (statusSalvo === 'encerrado' || statusSalvo === 'vencido') {
    return false; // Terminais nunca transicionam
  }

  // Se o cálculo disser o mesmo que está salvo, não precisa fazer nada.
  // Isso garante idempotência do cron.
  if (statusSalvo === statusCalculado) {
    return false;
  }

  // Só esses dois caminhos são válidos para transição por tempo
  if (statusSalvo === 'espera' && statusCalculado === 'alerta') return true;
  if (statusSalvo === 'espera' && statusCalculado === 'vencido') return true; // Vai em 2 passos na Camada 3
  if (statusSalvo === 'alerta' && statusCalculado === 'vencido') return true;

  // Qualquer outro caso (ex: alerta -> espera) é correção, não transição por tempo
  return false;
}

/**
 * Helper para a Camada 2: dado um status calculado após correção,
 * diz se ele é aceitável para correção.
 * Correção só pode resultar em espera ou alerta, nunca vencido.
 */
export function isStatusValidoParaCorrecao(
  statusCalculado: string
): boolean {
  return statusCalculado === 'espera' || statusCalculado === 'alerta';
}

export function calcularDentroDoPeriodoAlerta(validade: IValidade): boolean {
  if (validade.validade === 'encerrado') return false;

  const hoje = obterHojeBrasilia();
  const dataValidade = startOfDay(parseISO(validade.data.data_iso));
  const diasAntecedencia = validade.alerta?.dias_antecedencia ?? 0;

  if (diasAntecedencia <= 0) return false;

  // DECISÃO #1 aqui também: se já venceu (data < hoje), não está mais em alerta
  // Se vence hoje (data == hoje), AINDA está em alerta
  if (isBefore(dataValidade, hoje)) {
    return false;
  }

  // DECISÃO #2 aqui também: usa o início EFETIVO, não o teórico
  const inicioAlertaStr = calcularDataInicioAlerta(validade.data.data_iso, diasAntecedencia);
  const inicioAlerta = startOfDay(parseISO(inicioAlertaStr));

  // Dentro do período: inicioEfetivo <= hoje <= dataValidade  
  const depoisOuIgualInicio =
    isAfter(hoje, inicioAlerta) || isEqual(hoje, inicioAlerta);
  const ateDataValidade =
    isBefore(hoje, dataValidade) || isEqual(hoje, dataValidade);

  return depoisOuIgualInicio && ateDataValidade;
};
