// Interface congelada - qualquer sender tem que respeitar isso
import type {IValidadeComStatus } from '../../types/validade.types.js';

export interface ResultadoEnvio {
  sucesso: boolean;
  canal: string;
  mensagemId?: string;
  erro?: string;
  totalItens?: number;
}

export interface EnviadorAlerta {
  canal: string;
  enviar(pendente: IValidadeComStatus[]): Promise<ResultadoEnvio>;
  enviarAvisoFalha?(dataReferencia: string): Promise<boolean>;
}