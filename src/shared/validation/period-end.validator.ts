import { registerDecorator, ValidationArguments, ValidationOptions } from 'class-validator';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The period end (this property) is not before `startProperty` and at most `maxDays` after it */
export function IsPeriodEnd(startProperty: string, maxDays: number, validationOptions?: ValidationOptions) {
  return function (target: object, propertyName: string) {
    registerDecorator({
      name: 'isPeriodEnd',
      target: target.constructor,
      propertyName,
      constraints: [startProperty, maxDays,],
      options: validationOptions,
      validator: {
        validate(value: unknown, args: ValidationArguments): boolean {
          const start = (args.object as Record<string, unknown>)[startProperty];
          if (typeof value !== 'string' || typeof start !== 'string') {
            return true;
          }
          const span = Date.parse(value) - Date.parse(start);
          return !Number.isNaN(span) && span >= 0 && span <= maxDays * DAY_MS;
        },
        defaultMessage(args: ValidationArguments): string {
          return `${args.property} must not be earlier than ${startProperty}, and the period must not exceed ${maxDays} days`;
        },
      },
    });
  };
}
