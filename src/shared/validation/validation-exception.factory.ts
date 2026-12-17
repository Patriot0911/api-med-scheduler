import { HttpStatus } from '@nestjs/common';
import { getMetadataStorage, ValidationError } from 'class-validator';
import { AppException } from '../exceptions/app.exception';
import { ErrorCode } from '../models/error-code.enum';
import { IApiFieldError, TErrorParams } from '../models/api-error.model';

type TConstraintMapping = { code: ErrorCode; params?: (args: unknown[]) => TErrorParams };

const CONSTRAINT_CODES: Record<string, TConstraintMapping> = {
  isNotEmpty: { code: ErrorCode.Required, },
  isDefined: { code: ErrorCode.Required, },
  isEmail: { code: ErrorCode.InvalidEmail, },
  isSafeHttpsUrl: { code: ErrorCode.InvalidUrl, },
  maxLength: { code: ErrorCode.TooLong, params: ([max,]) => ({ max: Number(max), }), },
  minLength: { code: ErrorCode.TooShort, params: ([min,]) => ({ min: Number(min), }), },
  isUuid: { code: ErrorCode.InvalidId, },
  isDate: { code: ErrorCode.InvalidDate, },
  isDateString: { code: ErrorCode.InvalidDate, },
  isWithinYears: { code: ErrorCode.InvalidDate, },
  isPeriodEnd: { code: ErrorCode.InvalidPeriod, params: ([, maxDays,]) => ({ maxDays: Number(maxDays), }), },
  min: { code: ErrorCode.TooSmall, params: ([min,]) => ({ min: Number(min), }), },
  max: { code: ErrorCode.TooLarge, params: ([max,]) => ({ max: Number(max), }), },
  arrayMinSize: { code: ErrorCode.TooFew, params: ([min,]) => ({ min: Number(min), }), },
  arrayMaxSize: { code: ErrorCode.TooMany, params: ([max,]) => ({ max: Number(max), }), },
  arrayUnique: { code: ErrorCode.Duplicates, },
  isEnum: { code: ErrorCode.InvalidOption, },
  isIn: { code: ErrorCode.InvalidOption, },
};

const findConstraintArgs = (error: ValidationError, constraint: string): unknown[] => {
  const target = error.target;
  if (!target || typeof target !== 'object' || Array.isArray(target)) {
    return [];
  }
  const metadata = getMetadataStorage()
    .getTargetValidationMetadatas(target.constructor, '', true, false)
    .find((item) => item.propertyName === error.property && (item.name === constraint || item.type === constraint));
  return (metadata?.constraints as unknown[] | undefined) ?? [];
};

const toFieldError = (error: ValidationError, field: string, constraint: string, message: string): IApiFieldError => {
  if (error.value === undefined || error.value === null) {
    return { field, code: ErrorCode.Required, message, };
  }
  const mapping = CONSTRAINT_CODES[constraint];
  if (!mapping) {
    return { field, code: ErrorCode.InvalidValue, message, };
  }
  const params = mapping.params?.(findConstraintArgs(error, constraint));
  // `MinLength(1)` is how a required string is declared
  if (mapping.code === ErrorCode.TooShort && params?.min === 1) {
    return { field, code: ErrorCode.Required, message, };
  }
  return { field, code: mapping.code, message, params, };
};

const flatten = (errors: ValidationError[], parentPath = ''): IApiFieldError[] => errors.flatMap((error) => {
  const field = parentPath ? `${parentPath}.${error.property}` : error.property;
  // one error per field: the first failed constraint is enough to fix it
  const [constraint, message,] = Object.entries(error.constraints ?? {})[0] ?? [];
  const own = constraint ? [toFieldError(error, field, constraint, message),] : [];
  return [...own, ...flatten(error.children ?? [], field),];
});

export const validationExceptionFactory = (errors: ValidationError[]): AppException => {
  const fieldErrors = flatten(errors);
  return new AppException(
    HttpStatus.BAD_REQUEST,
    ErrorCode.ValidationFailed,
    fieldErrors.map((error) => error.message).join('; ') || 'Validation failed',
    { errors: fieldErrors, },
  );
};
