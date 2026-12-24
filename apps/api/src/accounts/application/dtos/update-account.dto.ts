import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { CURRENCY_CODES } from '../../domain/currency-codes';

export class UpdateAccountDto {
  @IsOptional() @IsString() @IsNotEmpty() name?: string;
  // Only while the account has no transactions besides its opening balance
  @IsOptional() @IsIn(CURRENCY_CODES) currencyCode?: string;
}
