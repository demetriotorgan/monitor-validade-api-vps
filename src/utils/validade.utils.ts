// utils/validade.utils.ts
import { parseISO, startOfDay, isBefore, isEqual, differenceInCalendarDays, subDays, isAfter } from 'date-fns';
import { IValidade, IValidadeComStatus} from '../types/validade.types.js';
import { calcularDiasRestantes, obterHojeBrasilia} from '../validade-lifecycle/tempo/tempo.js';
import { StatusValidade } from '../types/status.type.js';
import { calcularDataInicioAlerta, calcularStatusValidade } from '../validade-lifecycle/calculo/calculo.js';
import {calcularDentroDoPeriodoAlerta} from '../validade-lifecycle/calculo/calculo.js'

export function formatarValidadeComStatus(validade: IValidade): IValidadeComStatus {
  // Só ENCERRADO é histórico congelado. É decisão humana.
  // VENCIDO agora recalcula todo dia, porque é só conta de tempo.
  const ehHistoricoCongelado = 
    validade.validade === 'encerrado';

  const validadeCalculada = ehHistoricoCongelado
    ? validade.validade
    : calcularStatusValidade(validade.data.data_iso, validade.alerta.dias_antecedencia);

   // Calcula UMA vez. Em encerrado, não calcula (preserva o short-circuit atual).
  const diasRestantes = ehHistoricoCongelado
    ? undefined
    : calcularDiasRestantes(validade.data.data_iso);

  // console.log('Dias restantes:', diasRestantes);

  // VENCE_HOJE é calculado na hora, não é salvo no banco.
  // Encerrado nunca é vence hoje.
  const venceHoje: boolean = validade.validade !== 'encerrado' && diasRestantes === 0;
    

  const resultado: IValidadeComStatus = {
    ...validade,
    validade: validadeCalculada,
    dentro_do_periodo_alerta: calcularDentroDoPeriodoAlerta(validade),
    data_inicio_alerta: calcularDataInicioAlerta(
      validade.data.data_iso,
      validade.alerta.dias_antecedencia
    ),
    venceHoje
  };

  // Só expõe dias_restantes para status editáveis (espera/alerta).
  // vencido ficaria negativo e encerrado ficaria congelado — ambos enganosos.
  if (validadeCalculada === 'espera' || validadeCalculada === 'alerta') {
    resultado.dias_restantes = diasRestantes;
  }
  return resultado
};