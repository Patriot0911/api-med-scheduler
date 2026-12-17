import { registerDecorator, ValidationArguments, ValidationOptions } from 'class-validator';

/** Not more than `years` before or after `now`; an invalid date is left to `IsDate` */
export const isWithinYears = (value: unknown, years: number, now: Date = new Date()): boolean => {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    return true;
  }
  const min = new Date(now);
  min.setFullYear(min.getFullYear() - years);
  const max = new Date(now);
  max.setFullYear(max.getFullYear() + years);
  return value >= min && value <= max;
};

export function IsWithinYears(years: number, validationOptions?: ValidationOptions) {
  return function (target: object, propertyName: string) {
    registerDecorator({
      name: 'isWithinYears',
      target: target.constructor,
      propertyName,
      constraints: [years,],
      options: validationOptions,
      validator: {
        validate(value: unknown): boolean {
          return isWithinYears(value, years);
        },
        defaultMessage(args: ValidationArguments): string {
          return `${args.property} must be within ${years} years from now`;
        },
      },
    });
  };
}
