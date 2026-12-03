import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { nameKey } from '../../common/name-key.util';
import { PrismaService } from '../../prisma/prisma.service';
import { BillService } from '../bill.service';
import { MAX_INSTALLMENTS } from '../dto/create-installments.dto';
import { formatBrl } from './format-brl';
import { ParsedNfe, parseNfeXml } from './nfe-xml.parser';

export interface UploadedNfeFile {
  originalname: string;
  size: number;
  buffer: Buffer;
}

export type NfeWarningCode =
  | 'NEW_SUPPLIER'
  | 'SUPPLIER_DOCUMENT_LINKED'
  | 'AMOUNT_MISMATCH'
  | 'MISSING_DUE_DATE'
  | 'POSSIBLE_DUPLICATE'
  | 'NOT_AUTHORIZED';

type SupplierProposal =
  | { status: 'existing'; id: string; name: string; document: string }
  | {
      status: 'matchedByName';
      id: string;
      name: string;
      tradeName: string | null;
      document: string;
    }
  | {
      status: 'new';
      name: string;
      tradeName: string | null;
      document: string;
    };

const MAX_DESCRIPTION_LENGTH = 120;

@Injectable()
export class NfeImportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly billService: BillService,
  ) {}

  async propose(file: UploadedNfeFile | undefined) {
    if (!file) {
      throw new BadRequestException('Envie o arquivo XML da NF-e');
    }
    if (!file.originalname.toLowerCase().endsWith('.xml')) {
      throw new BadRequestException(
        'Só arquivos XML da NF-e são aceitos nesta importação',
      );
    }

    const nfe = parseNfeXml(file.buffer);
    const company = await this.companyOf(nfe);
    await this.billService.assertAccessKeyAvailable(nfe.accessKey);
    const supplier = await this.supplierOf(nfe);

    const duplicates = nfe.duplicates ?? [
      { label: '1', dueDate: null, amount: nfe.totalAmount },
    ];
    if (duplicates.length > MAX_INSTALLMENTS) {
      throw new UnprocessableEntityException(
        `A nota tem ${duplicates.length} duplicatas; o limite é ${MAX_INSTALLMENTS}`,
      );
    }

    const possibleDuplicates =
      supplier.status === 'new'
        ? []
        : await this.billService.findDuplicates({
            supplierId: supplier.id,
            documentNumber: nfe.number,
          });

    return {
      accessKey: nfe.accessKey,
      number: nfe.number,
      series: nfe.series,
      issueDate: nfe.issueDate,
      authorized: nfe.authorized,
      totalAmount: nfe.totalAmount.toFixed(2),
      description: this.description(nfe.items),
      company: {
        id: company.id,
        legalName: company.legalName,
        cnpj: company.cnpj,
      },
      supplier,
      installments: duplicates.map((item) => ({
        label: item.label,
        dueDate: item.dueDate,
        amount: item.amount.toFixed(2),
      })),
      warnings: this.warnings(nfe, supplier, possibleDuplicates.length),
      possibleDuplicates,
    };
  }

  private async companyOf(nfe: ParsedNfe) {
    const company = nfe.recipientDocument
      ? await this.prisma.company.findUnique({
          where: { cnpj: nfe.recipientDocument },
        })
      : null;
    if (!company) {
      throw new UnprocessableEntityException(
        'Esta nota não foi emitida para nenhuma empresa cadastrada',
      );
    }
    return company;
  }

  private async supplierOf(nfe: ParsedNfe): Promise<SupplierProposal> {
    const { document, name, tradeName } = nfe.issuer;
    const byDocument = await this.prisma.supplier.findFirst({
      where: { document },
      orderBy: { createdAt: 'asc' },
    });
    if (byDocument) {
      return {
        status: 'existing',
        id: byDocument.id,
        name: byDocument.name,
        document,
      };
    }

    const byName = await this.prisma.supplier.findUnique({
      where: { nameKey: nameKey(name) },
    });
    if (byName?.document) {
      throw new ConflictException(
        `Já existe o fornecedor "${byName.name}" com outro CNPJ/CPF (${byName.document}); ajuste o cadastro antes de importar`,
      );
    }
    if (byName) {
      return {
        status: 'matchedByName',
        id: byName.id,
        name: byName.name,
        tradeName,
        document,
      };
    }
    return { status: 'new', name, tradeName, document };
  }

  private description(items: string[]) {
    if (items.length === 0) {
      return '';
    }
    const first = items[0].slice(0, MAX_DESCRIPTION_LENGTH);
    const others = items.length - 1;
    if (others === 0) {
      return first;
    }
    return `${first} (+${others} ${others === 1 ? 'item' : 'itens'})`;
  }

  private warnings(
    nfe: ParsedNfe,
    supplier: SupplierProposal,
    duplicateCount: number,
  ) {
    const warnings: { code: NfeWarningCode; message: string }[] = [];
    if (!nfe.authorized) {
      warnings.push({
        code: 'NOT_AUTHORIZED',
        message:
          'Arquivo sem protocolo de autorização: confira se a nota foi autorizada pela SEFAZ',
      });
    }
    if (supplier.status === 'new') {
      warnings.push({
        code: 'NEW_SUPPLIER',
        message: `Fornecedor novo: "${supplier.name}" será cadastrado ao salvar`,
      });
    }
    if (supplier.status === 'matchedByName') {
      warnings.push({
        code: 'SUPPLIER_DOCUMENT_LINKED',
        message: `Fornecedor "${supplier.name}" encontrado pelo nome; o CNPJ/CPF da nota será gravado no cadastro`,
      });
    }
    if (nfe.duplicates) {
      const sum = nfe.duplicates.reduce(
        (acc, item) => acc.plus(item.amount),
        new Prisma.Decimal(0),
      );
      if (!sum.equals(nfe.totalAmount)) {
        warnings.push({
          code: 'AMOUNT_MISMATCH',
          message: `A soma das duplicatas (${formatBrl(sum)}) difere do total da nota (${formatBrl(nfe.totalAmount)}) em ${formatBrl(sum.minus(nfe.totalAmount).abs())}`,
        });
      }
    }
    const missingDueDate = nfe.duplicates
      ? nfe.duplicates.some((item) => item.dueDate === null)
      : true;
    if (missingDueDate) {
      warnings.push({
        code: 'MISSING_DUE_DATE',
        message: nfe.duplicates
          ? 'Há duplicatas sem vencimento: preencha antes de salvar'
          : 'A nota não tem duplicatas: o boleto foi criado com o valor total e precisa de vencimento',
      });
    }
    if (duplicateCount > 0) {
      warnings.push({
        code: 'POSSIBLE_DUPLICATE',
        message:
          'Já existem boletos deste fornecedor com o mesmo número de NF lançados antes',
      });
    }
    return warnings;
  }
}
