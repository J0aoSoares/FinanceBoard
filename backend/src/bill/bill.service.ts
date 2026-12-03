import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  PaymentMethod,
  PaymentMethodType,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  billDateBasisWhere,
  billPeriodWhere,
} from '../common/bill-period.util';
import {
  boletoReferenceError,
  normalizeBoletoReference,
} from '../common/digitable-line.util';
import { documentNumberKey } from '../common/document-number.util';
import { nameKey } from '../common/name-key.util';
import { isValidAccessKey } from '../common/nfe-access-key.util';
import { monthRange, startOfTodayUtc } from '../common/period.util';
import { CreateBillDto } from './dto/create-bill.dto';
import {
  CreateInstallmentsDto,
  InstallmentDto,
  NewSupplierDto,
} from './dto/create-installments.dto';
import { FindDuplicatesQueryDto } from './dto/find-duplicates-query.dto';
import {
  BillStatusFilter,
  ListBillsQueryDto,
} from './dto/list-bills-query.dto';
import { PayBillDto } from './dto/pay-bill.dto';
import { UpdateBillDto } from './dto/update-bill.dto';
import {
  CLEARED_CARD_PAYMENT,
  CLEARED_PAYMENT,
  PaymentDetailsResolver,
  ResolvedPayment,
} from '../payment/payment-details.resolver';
import {
  NO_PAYMENT_METHOD_KEY,
  paymentMethodTotals,
} from '../payment/payment-totals';

const billInclude = {
  company: true,
  project: true,
  category: true,
  supplier: true,
  plannedPaymentMethod: true,
  paymentMethod: true,
  bank: true,
  card: { include: { issuerBank: true } },
  group: {
    include: {
      bills: {
        select: {
          id: true,
          amount: true,
          status: true,
        },
        orderBy: { installmentNumber: 'asc' },
      },
    },
  },
} satisfies Prisma.BillInclude;

type BillWithRelations = Prisma.BillGetPayload<{ include: typeof billInclude }>;
type GroupMember = NonNullable<BillWithRelations['group']>['bills'][number];

@Injectable()
export class BillService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly paymentResolver: PaymentDetailsResolver,
  ) {}

  async create(dto: CreateBillDto) {
    const amount = this.toPositiveDecimal(
      dto.amount,
      'Valor deve ser maior que zero',
    );
    this.assertDateOrder(dto.issueDate ?? null, dto.dueDate);
    const digitableLine = this.digitableLineValue(dto.digitableLine) ?? null;
    await this.assertPlannedMethod(dto.plannedPaymentMethodId, digitableLine);
    const payment = await this.paymentResolver.resolveOptional(
      dto.paymentDate,
      dto,
      { companyId: dto.companyId, direction: 'outflow' },
    );

    try {
      const bill = await this.prisma.bill.create({
        data: {
          documentNumber: dto.documentNumber ?? null,
          description: dto.description,
          digitableLine,
          amount,
          issueDate: this.optionalDate(dto.issueDate),
          dueDate: new Date(dto.dueDate),
          ...this.paymentFields(dto.paymentDate, payment),
          companyId: dto.companyId,
          projectId: dto.projectId ?? null,
          categoryId: dto.categoryId,
          supplierId: dto.supplierId,
          plannedPaymentMethodId: dto.plannedPaymentMethodId ?? null,
        },
        include: billInclude,
      });
      return this.toResponse(bill);
    } catch (error) {
      throw this.translateWriteError(error);
    }
  }

  async createInstallments(
    dto: CreateInstallmentsDto,
    importedById: string | null = null,
  ) {
    if (dto.newSupplier && dto.supplierId) {
      throw new BadRequestException(
        'Informe o fornecedor cadastrado ou o novo fornecedor, não os dois',
      );
    }
    if (dto.accessKey) {
      if (!isValidAccessKey(dto.accessKey)) {
        throw new BadRequestException('Chave de acesso da nota é inválida');
      }
      await this.assertAccessKeyAvailable(dto.accessKey);
    }
    const total =
      dto.totalAmount === undefined
        ? null
        : this.toPositiveDecimal(
            dto.totalAmount,
            'Valor total da NF deve ser maior que zero',
          );
    this.assertUniqueLabels(dto.installments.map((item) => item.label));
    const planned = await this.plannedMethod(dto.plannedPaymentMethodId);

    const installments: Array<
      Omit<InstallmentDto, 'amount' | 'digitableLine'> & {
        amount: Prisma.Decimal;
        digitableLine: string | null | undefined;
        payment: ResolvedPayment | null;
      }
    > = [];
    for (const item of dto.installments) {
      const prefix = `Boleto ${item.label}: `;
      const amount = this.toPositiveDecimal(
        item.amount,
        `${prefix}valor deve ser maior que zero`,
      );
      if (dto.issueDate && new Date(item.dueDate) < new Date(dto.issueDate)) {
        throw new BadRequestException(
          `${prefix}vencimento não pode ser anterior à emissão da NF`,
        );
      }
      const digitableLine = this.digitableLineValue(item.digitableLine, prefix);
      this.assertDigitableLineFits(planned, digitableLine, prefix);
      const payment = await this.withPrefix(prefix, () =>
        this.paymentResolver.resolveOptional(item.paymentDate, item, {
          companyId: dto.companyId,
          direction: 'outflow',
        }),
      );
      installments.push({ ...item, amount, digitableLine, payment });
    }

    const sum = installments.reduce(
      (acc, item) => acc.plus(item.amount),
      new Prisma.Decimal(0),
    );
    if (total && !sum.equals(total)) {
      throw new BadRequestException(
        `A soma dos boletos (${sum.toFixed(2)}) é diferente do valor total da NF (${total.toFixed(2)})`,
      );
    }

    try {
      const groupId = await this.prisma.$transaction(async (tx) => {
        const supplierId = dto.newSupplier
          ? await this.resolveNewSupplier(tx, dto.newSupplier)
          : dto.supplierId;
        const group = await tx.billGroup.create({
          data: {
            accessKey: dto.accessKey ?? null,
            importedById: dto.accessKey ? importedById : null,
          },
        });
        await tx.bill.createMany({
          data: installments.map((item, index) => ({
            documentNumber: dto.documentNumber ?? null,
            description: dto.description,
            digitableLine: item.digitableLine ?? null,
            installmentLabel: item.label,
            installmentNumber: index + 1,
            amount: item.amount,
            issueDate: this.optionalDate(dto.issueDate),
            dueDate: new Date(item.dueDate),
            ...this.paymentFields(item.paymentDate, item.payment),
            companyId: dto.companyId,
            projectId: dto.projectId ?? null,
            categoryId: dto.categoryId,
            supplierId,
            plannedPaymentMethodId: dto.plannedPaymentMethodId ?? null,
            groupId: group.id,
          })),
        });
        return group.id;
      });

      const bills = await this.prisma.bill.findMany({
        where: { groupId },
        include: billInclude,
        orderBy: { installmentNumber: 'asc' },
      });
      return bills.map((bill) => this.toResponse(bill));
    } catch (error) {
      if (dto.accessKey && this.isUniqueViolation(error, 'accessKey')) {
        await this.assertAccessKeyAvailable(dto.accessKey);
      }
      if (this.isUniqueViolation(error, 'nameKey')) {
        throw new ConflictException(
          'Já existe um fornecedor com este nome; tente importar de novo',
        );
      }
      throw this.translateWriteError(error);
    }
  }

  async assertAccessKeyAvailable(accessKey: string) {
    const group = await this.prisma.billGroup.findUnique({
      where: { accessKey },
      select: { createdAt: true, importedBy: { select: { name: true } } },
    });
    if (!group) {
      return;
    }
    const date = new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(group.createdAt);
    const author = group.importedBy ? ` por ${group.importedBy.name}` : '';
    throw new ConflictException(
      `Esta NF-e já foi importada em ${date}${author}`,
    );
  }

  private async resolveNewSupplier(
    tx: Prisma.TransactionClient,
    supplier: NewSupplierDto,
  ) {
    const byDocument = await tx.supplier.findFirst({
      where: { document: supplier.document },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (byDocument) {
      return byDocument.id;
    }
    const key = nameKey(supplier.name);
    const byName = await tx.supplier.findUnique({ where: { nameKey: key } });
    if (byName?.document) {
      throw new ConflictException(
        `Já existe o fornecedor "${byName.name}" com outro CNPJ/CPF (${byName.document}); ajuste o cadastro antes de importar`,
      );
    }
    if (byName) {
      await tx.supplier.update({
        where: { id: byName.id },
        data: { document: supplier.document },
      });
      return byName.id;
    }
    const created = await tx.supplier.create({
      data: { name: supplier.name, nameKey: key, document: supplier.document },
      select: { id: true },
    });
    return created.id;
  }

  private isUniqueViolation(error: unknown, field: string) {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002' &&
      String(error.meta?.target ?? '').includes(field)
    );
  }

  async findAll(query: ListBillsQueryDto) {
    const bills = await this.prisma.bill.findMany({
      where: this.listWhere(query),
      include: billInclude,
      orderBy: [{ dueDate: 'asc' }, { installmentNumber: 'asc' }],
    });
    return bills.map((bill) => this.toResponse(bill));
  }

  async paymentMethodTotals(query: ListBillsQueryDto) {
    const bills = await this.prisma.bill.findMany({
      where: this.listWhere(query),
      select: { amount: true, status: true, paymentMethod: true },
    });
    return paymentMethodTotals(
      bills.map((bill) => ({
        amount: bill.amount,
        paid: this.isPaid(bill),
        paymentMethod: bill.paymentMethod,
      })),
    );
  }

  private listWhere(query: ListBillsQueryDto): Prisma.BillWhereInput {
    if (query.regime && query.dateBasis) {
      throw new BadRequestException(
        'Informe regime ou dateBasis, não os dois ao mesmo tempo',
      );
    }

    const filters: Prisma.BillWhereInput[] = [];

    if (query.companyId) {
      filters.push({ companyId: query.companyId });
    }
    if (query.projectId) {
      filters.push({ projectId: query.projectId });
    }
    if (query.categoryId) {
      filters.push({ categoryId: query.categoryId });
    }
    if (query.supplierId) {
      filters.push({ supplierId: query.supplierId });
    }
    if (query.status) {
      filters.push(this.statusFilter(query.status));
    }
    if (query.paymentMethodId) {
      filters.push(
        query.paymentMethodId === NO_PAYMENT_METHOD_KEY
          ? { status: PaymentStatus.PAID, paymentMethodId: null }
          : { paymentMethodId: query.paymentMethodId },
      );
    }
    if (query.cardId) {
      filters.push({ cardId: query.cardId });
    }
    if (query.month) {
      const { start, end } = monthRange(query.month);
      filters.push(
        query.dateBasis
          ? billDateBasisWhere(start, end, query.dateBasis)
          : billPeriodWhere(start, end, query.regime),
      );
    }

    return filters.length > 0 ? { AND: filters } : {};
  }

  private statusFilter(status: BillStatusFilter): Prisma.BillWhereInput {
    if (status === BillStatusFilter.PAID) {
      return { status: PaymentStatus.PAID };
    }

    const dueDateFilter =
      status === BillStatusFilter.OVERDUE
        ? { lt: startOfTodayUtc() }
        : { gte: startOfTodayUtc() };

    return { status: PaymentStatus.PENDING, dueDate: dueDateFilter };
  }

  async findDuplicates(query: FindDuplicatesQueryDto) {
    const key = documentNumberKey(query.documentNumber);
    if (key === '') {
      return [];
    }

    const excluded = query.excludeBillId
      ? await this.prisma.bill.findUnique({
          where: { id: query.excludeBillId },
          select: { id: true, groupId: true },
        })
      : null;

    const candidates = await this.prisma.bill.findMany({
      where: {
        supplierId: query.supplierId,
        documentNumber: { not: null },
        ...(excluded
          ? excluded.groupId
            ? {
                OR: [{ groupId: null }, { groupId: { not: excluded.groupId } }],
              }
            : { id: { not: excluded.id } }
          : {}),
      },
      select: {
        id: true,
        groupId: true,
        documentNumber: true,
        issueDate: true,
        createdAt: true,
        amount: true,
        company: { select: { legalName: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    const matches = new Map<
      string,
      {
        groupId: string | null;
        documentNumber: string;
        issueDate: Date | null;
        createdAt: Date;
        companyName: string;
        billCount: number;
        totalAmount: Prisma.Decimal;
      }
    >();
    for (const bill of candidates) {
      if (documentNumberKey(bill.documentNumber ?? '') !== key) {
        continue;
      }
      const matchKey = bill.groupId ?? bill.id;
      const match = matches.get(matchKey) ?? {
        groupId: bill.groupId,
        documentNumber: bill.documentNumber as string,
        issueDate: bill.issueDate,
        createdAt: bill.createdAt,
        companyName: bill.company.legalName,
        billCount: 0,
        totalAmount: new Prisma.Decimal(0),
      };
      match.billCount += 1;
      match.totalAmount = match.totalAmount.plus(bill.amount);
      matches.set(matchKey, match);
    }

    return [...matches.values()].map((match) => ({
      ...match,
      totalAmount: match.totalAmount.toFixed(2),
    }));
  }

  async findOne(id: string) {
    const bill = await this.prisma.bill.findUnique({
      where: { id },
      include: billInclude,
    });
    if (!bill) {
      throw new NotFoundException('Boleto não encontrado');
    }
    return this.toResponse(bill);
  }

  async update(id: string, dto: UpdateBillDto) {
    const existing = await this.prisma.bill.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Boleto não encontrado');
    }
    if (existing.status === PaymentStatus.PAID && this.changesBeyondNf(dto)) {
      throw new ConflictException(
        'Boleto já pago: só os dados da NF podem ser alterados; estorne o pagamento para mudar o restante',
      );
    }

    const amount =
      dto.amount === undefined
        ? undefined
        : this.toPositiveDecimal(dto.amount, 'Valor deve ser maior que zero');
    const amountChanges = amount ? { amount } : {};

    const nfChanges = {
      documentNumber: dto.documentNumber,
      issueDate:
        dto.issueDate === undefined
          ? undefined
          : this.optionalDate(dto.issueDate),
    };
    const issueDate =
      nfChanges.issueDate === undefined
        ? existing.issueDate
        : nfChanges.issueDate;
    this.assertDateOrder(issueDate, dto.dueDate ?? existing.dueDate);
    const digitableLine = this.digitableLineValue(dto.digitableLine);
    if (dto.plannedPaymentMethodId) {
      await this.paymentResolver.assertPlannedMethod(
        dto.plannedPaymentMethodId,
      );
    }
    const plannedId =
      dto.plannedPaymentMethodId === undefined
        ? existing.plannedPaymentMethodId
        : dto.plannedPaymentMethodId;
    this.assertDigitableLineFits(
      plannedId
        ? await this.prisma.paymentMethod.findUnique({
            where: { id: plannedId },
          })
        : null,
      digitableLine === undefined ? existing.digitableLine : digitableLine,
    );

    // Número e emissão são da NF: valem para todos os boletos do grupo.
    const siblings = existing.groupId
      ? await this.prisma.bill.findMany({
          where: { groupId: existing.groupId, id: { not: id } },
          select: { installmentLabel: true, dueDate: true },
        })
      : [];
    if (nfChanges.issueDate !== undefined) {
      for (const sibling of siblings) {
        this.assertDateOrder(
          issueDate,
          sibling.dueDate,
          `Boleto ${sibling.installmentLabel}: `,
        );
      }
    }
    const propagateNf =
      siblings.length > 0 &&
      (nfChanges.documentNumber !== undefined ||
        nfChanges.issueDate !== undefined);

    try {
      const bill = await this.prisma.$transaction(async (tx) => {
        if (propagateNf) {
          await tx.bill.updateMany({
            where: { groupId: existing.groupId, id: { not: id } },
            data: nfChanges,
          });
        }
        return tx.bill.update({
          where: { id },
          data: {
            ...amountChanges,
            ...nfChanges,
            description: dto.description,
            digitableLine,
            plannedPaymentMethodId: dto.plannedPaymentMethodId,
            dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
            companyId: dto.companyId,
            projectId: dto.projectId,
            categoryId: dto.categoryId,
            supplierId: dto.supplierId,
          },
          include: billInclude,
        });
      });
      return this.toResponse(bill);
    } catch (error) {
      throw this.translateWriteError(error);
    }
  }

  private changesBeyondNf(dto: UpdateBillDto) {
    return Object.entries(dto).some(
      ([key, value]) =>
        value !== undefined && key !== 'documentNumber' && key !== 'issueDate',
    );
  }

  private optionalDate(value: string | null | undefined) {
    return value ? new Date(value) : null;
  }

  async registerPayment(id: string, dto: PayBillDto) {
    const bill = await this.prisma.bill.findUnique({ where: { id } });
    if (!bill) {
      throw new NotFoundException('Boleto não encontrado');
    }
    if (bill.status === PaymentStatus.PAID) {
      throw new ConflictException('Este boleto já está pago');
    }
    const payment = await this.paymentResolver.resolve(dto, {
      companyId: bill.companyId,
      direction: 'outflow',
    });

    const updated = await this.prisma.bill.update({
      where: { id },
      data: {
        status: PaymentStatus.PAID,
        paymentDate: new Date(dto.paymentDate),
        ...payment,
      },
      include: billInclude,
    });
    return this.toResponse(updated);
  }

  async removePayment(id: string) {
    const bill = await this.prisma.bill.findUnique({ where: { id } });
    if (!bill) {
      throw new NotFoundException('Boleto não encontrado');
    }
    if (bill.status !== PaymentStatus.PAID) {
      throw new ConflictException(
        'Este boleto não possui pagamento registrado',
      );
    }

    const updated = await this.prisma.bill.update({
      where: { id },
      data: {
        status: PaymentStatus.PENDING,
        paymentDate: null,
        ...CLEARED_PAYMENT,
        ...CLEARED_CARD_PAYMENT,
      },
      include: billInclude,
    });
    return this.toResponse(updated);
  }

  async remove(id: string) {
    const existing = await this.prisma.bill.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Boleto não encontrado');
    }
    if (this.isPaid(existing)) {
      throw new ConflictException(
        'Não é possível excluir um boleto pago; estorne o pagamento antes',
      );
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        const bill = await tx.bill.delete({ where: { id } });
        if (
          bill.groupId &&
          (await tx.bill.count({ where: { groupId: bill.groupId } })) === 0
        ) {
          await tx.billGroup.delete({ where: { id: bill.groupId } });
        }
      });
    } catch (error) {
      throw this.translateWriteError(error);
    }
  }

  async removeGroup(groupId: string) {
    const group = await this.prisma.billGroup.findUnique({
      where: { id: groupId },
      include: { bills: true },
    });
    if (!group) {
      throw new NotFoundException('NF não encontrada');
    }
    if (group.bills.some((bill) => this.isPaid(bill))) {
      throw new ConflictException(
        'Não é possível excluir a NF: há boletos pagos. Estorne os pagamentos antes',
      );
    }

    await this.prisma.$transaction([
      this.prisma.bill.deleteMany({ where: { groupId } }),
      this.prisma.billGroup.delete({ where: { id: groupId } }),
    ]);
  }

  private toResponse(bill: BillWithRelations) {
    const { group, ...rest } = bill;
    const effectiveStatus =
      bill.status === PaymentStatus.PAID
        ? BillStatusFilter.PAID
        : bill.dueDate < startOfTodayUtc()
          ? BillStatusFilter.OVERDUE
          : BillStatusFilter.PENDING;
    return {
      ...rest,
      effectiveStatus,
      group: group ? this.summarizeGroup(bill.id, group.id, group.bills) : null,
    };
  }

  private summarizeGroup(
    billId: string,
    groupId: string,
    members: GroupMember[],
  ) {
    return {
      id: groupId,
      position: members.findIndex((member) => member.id === billId) + 1,
      billCount: members.length,
      paidCount: members.filter((member) => this.isPaid(member)).length,
      totalAmount: members
        .reduce((acc, member) => acc.plus(member.amount), new Prisma.Decimal(0))
        .toFixed(2),
    };
  }

  private isPaid(bill: { status: PaymentStatus }) {
    return bill.status === PaymentStatus.PAID;
  }

  private paymentFields(
    paymentDate: string | undefined,
    payment: ResolvedPayment | null,
  ) {
    return paymentDate
      ? {
          status: PaymentStatus.PAID,
          paymentDate: new Date(paymentDate),
          ...payment,
        }
      : {};
  }

  private async plannedMethod(id: string | null | undefined) {
    return id ? this.paymentResolver.assertPlannedMethod(id) : null;
  }

  private async assertPlannedMethod(
    id: string | null | undefined,
    digitableLine: string | null,
  ) {
    this.assertDigitableLineFits(await this.plannedMethod(id), digitableLine);
  }

  private assertDigitableLineFits(
    planned: PaymentMethod | null,
    digitableLine: string | null | undefined,
    prefix = '',
  ) {
    if (
      planned &&
      planned.type !== PaymentMethodType.BANK_SLIP &&
      digitableLine
    ) {
      throw new BadRequestException(
        `${prefix}linha digitável só se aplica quando a forma prevista é Boleto, não ${planned.name}`,
      );
    }
  }

  private async withPrefix<T>(prefix: string, run: () => Promise<T>) {
    try {
      return await run();
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw new BadRequestException(`${prefix}${error.message}`);
      }
      throw error;
    }
  }

  private digitableLineValue(value: string | null | undefined, prefix = '') {
    if (value === undefined) {
      return undefined;
    }
    if (value === null || value.trim() === '') {
      return null;
    }
    const error = boletoReferenceError(value);
    if (error) {
      throw new BadRequestException(`${prefix}${error}`);
    }
    return normalizeBoletoReference(value);
  }

  private assertUniqueLabels(labels: string[]) {
    const seen = new Set<string>();
    for (const label of labels) {
      const key = label.toLocaleUpperCase('pt-BR');
      if (seen.has(key)) {
        throw new BadRequestException(
          `Rótulo de boleto repetido na NF: ${label}`,
        );
      }
      seen.add(key);
    }
  }

  private toPositiveDecimal(value: string, message: string) {
    const decimal = new Prisma.Decimal(value);
    if (decimal.lte(0)) {
      throw new BadRequestException(message);
    }
    return decimal;
  }

  private assertDateOrder(
    issueDate: string | Date | null,
    dueDate: string | Date,
    prefix = '',
  ) {
    if (issueDate && new Date(dueDate) < new Date(issueDate)) {
      throw new BadRequestException(
        prefix
          ? `${prefix}vencimento não pode ser anterior à emissão da NF`
          : 'Data de vencimento não pode ser anterior à emissão da NF',
      );
    }
  }

  private translateWriteError(error: unknown) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2003') {
        const field = String(error.meta?.field_name ?? '');
        if (field.includes('companyId')) {
          return new BadRequestException('Empresa informada não existe');
        }
        if (field.includes('projectId')) {
          return new BadRequestException('Obra informada não existe');
        }
        if (field.includes('categoryId')) {
          return new BadRequestException('Categoria informada não existe');
        }
        if (field.includes('supplierId')) {
          return new BadRequestException('Fornecedor informado não existe');
        }
        return new BadRequestException('Registro relacionado não existe');
      }
      if (error.code === 'P2025') {
        return new NotFoundException('Boleto não encontrado');
      }
    }
    return error;
  }
}
