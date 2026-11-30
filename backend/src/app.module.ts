import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { RolesGuard } from './auth/guards/roles.guard';
import { UserModule } from './user/user.module';
import { CompanyModule } from './company/company.module';
import { ProjectModule } from './project/project.module';
import { ClientModule } from './client/client.module';
import { SupplierModule } from './supplier/supplier.module';
import { CategoryModule } from './category/category.module';
import { BillModule } from './bill/bill.module';
import { ReceivableModule } from './receivable/receivable.module';
import { ProjectBillingModule } from './project-billing/project-billing.module';
import { BankModule } from './bank/bank.module';
import { ReportModule } from './report/report.module';
import { PaymentModule } from './payment/payment.module';
import { PaymentMethodModule } from './payment-method/payment-method.module';
import { CardModule } from './card/card.module';
import { validateEnv } from './config/env.validation';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    PrismaModule,
    AuthModule,
    UserModule,
    CompanyModule,
    ProjectModule,
    ClientModule,
    SupplierModule,
    CategoryModule,
    BillModule,
    ReceivableModule,
    ProjectBillingModule,
    BankModule,
    ReportModule,
    PaymentModule,
    PaymentMethodModule,
    CardModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
