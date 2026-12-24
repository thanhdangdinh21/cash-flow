import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { CURRENCY_CODES } from '../../../accounts/domain/currency-codes';

export class RegisterDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(2)
  name: string;

  @IsString()
  @MinLength(8)
  password: string;

  // Currency of the first wallet (default USD). Not a user setting: every
  // wallet has its own currency.
  @IsOptional()
  @IsIn(CURRENCY_CODES)
  currencyCode?: string;
}
