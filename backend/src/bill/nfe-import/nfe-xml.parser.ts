import {
  BadRequestException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { onlyDigits } from '../../common/br-document.util';
import { isValidAccessKey } from '../../common/nfe-access-key.util';

export const MAX_NFE_FILE_BYTES = 2 * 1024 * 1024;

const AUTHORIZED_STATUSES = new Set(['100', '150']);
const CANCELLED_STATUSES = new Set(['101', '135', '151', '155']);
const DENIED_STATUSES = new Set(['110', '301', '302', '303']);
const NFE_MODEL = '55';
const MONEY = /^\d+(\.\d{1,2})?$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const FORBIDDEN_MARKUP = /<!\s*(DOCTYPE|ENTITY)/i;
const MAX_LABEL_LENGTH = 20;

export interface ParsedDuplicate {
  label: string;
  dueDate: string | null;
  amount: Prisma.Decimal;
}

export interface ParsedNfe {
  accessKey: string;
  number: string;
  series: string;
  issueDate: string | null;
  authorized: boolean;
  issuer: { document: string; name: string; tradeName: string | null };
  recipientDocument: string | null;
  totalAmount: Prisma.Decimal;
  duplicates: ParsedDuplicate[] | null;
  items: string[];
}

type XmlNode = Record<string, unknown>;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true,
  parseTagValue: false,
  parseAttributeValue: false,
  processEntities: false,
  htmlEntities: false,
  ignoreDeclaration: true,
  ignorePiTags: true,
  trimValues: true,
  isArray: (name) => name === 'dup' || name === 'det',
});

const invalid = (message: string) => new BadRequestException(message);

function node(value: unknown): XmlNode | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as XmlNode)
    : undefined;
}

function text(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const trimmedValue = value.trim();
    return trimmedValue === '' ? undefined : trimmedValue;
  }
  const element = node(value);
  return element ? text(element['#text']) : undefined;
}

function list(value: unknown): XmlNode[] {
  return Array.isArray(value)
    ? value.map(node).filter((item): item is XmlNode => item !== undefined)
    : [];
}

function money(value: unknown, field: string): Prisma.Decimal {
  const raw = text(value);
  if (!raw || !MONEY.test(raw)) {
    throw invalid(`Valor inválido na nota: ${field}`);
  }
  return new Prisma.Decimal(raw);
}

function datePart(value: unknown): string | null {
  const raw = text(value);
  if (!raw) {
    return null;
  }
  const date = raw.slice(0, 10);
  return ISO_DATE.test(date) ? date : null;
}

export function readNfeText(buffer: Buffer): string {
  if (buffer.length === 0) {
    throw invalid('Arquivo vazio');
  }
  const content = buffer.toString('utf8').replace(/^﻿/, '').trim();
  if (!content.startsWith('<')) {
    throw invalid('Envie o arquivo XML da NF-e');
  }
  if (FORBIDDEN_MARKUP.test(content)) {
    throw invalid('Arquivo XML com DTD ou entidades não é aceito');
  }
  return content;
}

function documentRoot(content: string) {
  if (XMLValidator.validate(content) !== true) {
    throw invalid('XML inválido ou corrompido');
  }
  const parsed = node(parser.parse(content)) ?? {};
  const proc = node(parsed.nfeProc);
  const nfe = node(proc ? proc.NFe : parsed.NFe);
  const infNFe = node(nfe?.infNFe);
  if (!infNFe) {
    throw invalid('O arquivo não é uma NF-e');
  }
  return { infNFe, infProt: node(node(proc?.protNFe)?.infProt) };
}

function isAuthorized(infProt: XmlNode | undefined, accessKey: string) {
  if (!infProt) {
    return false;
  }
  const status = text(infProt.cStat) ?? '';
  const reason = text(infProt.xMotivo);
  const detail = reason ? ` (${status}: ${reason})` : ` (${status})`;
  if (CANCELLED_STATUSES.has(status)) {
    throw new UnprocessableEntityException(
      `Nota cancelada não pode ser importada${detail}`,
    );
  }
  if (DENIED_STATUSES.has(status)) {
    throw new UnprocessableEntityException(
      `Nota denegada não pode ser importada${detail}`,
    );
  }
  if (!AUTHORIZED_STATUSES.has(status)) {
    throw new UnprocessableEntityException(
      `Nota não autorizada pela SEFAZ${detail}`,
    );
  }
  const protocolKey = text(infProt.chNFe);
  if (protocolKey && protocolKey !== accessKey) {
    throw invalid('O protocolo de autorização não corresponde a esta nota');
  }
  return true;
}

function duplicatesOf(cobr: XmlNode | undefined): ParsedDuplicate[] | null {
  const dups = list(cobr?.dup);
  if (dups.length === 0) {
    return null;
  }
  return dups.map((dup, index) => ({
    label: (text(dup.nDup) ?? String(index + 1).padStart(3, '0')).slice(
      0,
      MAX_LABEL_LENGTH,
    ),
    dueDate: datePart(dup.dVenc),
    amount: money(dup.vDup, `duplicata ${index + 1}`),
  }));
}

export function parseNfeXml(buffer: Buffer): ParsedNfe {
  const { infNFe, infProt } = documentRoot(readNfeText(buffer));

  const accessKey = onlyDigits(text(infNFe['@_Id']) ?? '');
  if (!isValidAccessKey(accessKey)) {
    throw invalid('Chave de acesso da nota é inválida');
  }

  const ide = node(infNFe.ide) ?? {};
  if (text(ide.mod) !== NFE_MODEL) {
    throw new UnprocessableEntityException(
      'Só NF-e (modelo 55) pode ser importada; cupom fiscal (NFC-e) não é aceito',
    );
  }
  const number = text(ide.nNF);
  if (!number) {
    throw invalid('Número da nota ausente');
  }

  const authorized = isAuthorized(infProt, accessKey);

  const emit = node(infNFe.emit) ?? {};
  const issuerDocument = onlyDigits(text(emit.CNPJ) ?? text(emit.CPF) ?? '');
  const issuerName = text(emit.xNome);
  if (!issuerDocument || !issuerName) {
    throw invalid('Emitente da nota sem CNPJ/CPF ou nome');
  }

  const dest = node(infNFe.dest) ?? {};
  const recipient = onlyDigits(text(dest.CNPJ) ?? text(dest.CPF) ?? '');
  const totals = node(node(infNFe.total)?.ICMSTot) ?? {};

  return {
    accessKey,
    number,
    series: text(ide.serie) ?? '',
    issueDate: datePart(ide.dhEmi) ?? datePart(ide.dEmi),
    authorized,
    issuer: {
      document: issuerDocument,
      name: issuerName,
      tradeName: text(emit.xFant) ?? null,
    },
    recipientDocument: recipient || null,
    totalAmount: money(totals.vNF, 'valor total'),
    duplicates: duplicatesOf(node(infNFe.cobr)),
    items: list(infNFe.det)
      .map((det) => text(node(det.prod)?.xProd))
      .filter((item): item is string => item !== undefined),
  };
}
