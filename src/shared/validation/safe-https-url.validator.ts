import { registerDecorator, ValidationArguments, ValidationOptions } from 'class-validator';

export const MAX_URL_LENGTH = 2048;

// whitespace and `\` (WHATWG URL reads it as `/` in https URLs); control characters — by code below
const FORBIDDEN_CHARACTERS = /[\s\\]/;

const isControlCharacter = (char: string): boolean => char.charCodeAt(0) <= 0x1F || char.charCodeAt(0) === 0x7F;
const hasControlCharacters = (value: string): boolean => [...value,].some(isControlCharacter);

/** The normalized `href` of an https URL without credentials, or null; the server never opens these URLs */
export const toSafeHttpsHref = (value: unknown): string | null => {
  if (typeof value !== 'string' || value.length > MAX_URL_LENGTH || FORBIDDEN_CHARACTERS.test(value) || hasControlCharacters(value)) {
    return null;
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password || !url.hostname || url.href.length > MAX_URL_LENGTH) {
    return null;
  }
  return url.href;
};

export function IsSafeHttpsUrl(validationOptions?: ValidationOptions) {
  return function (target: object, propertyName: string) {
    registerDecorator({
      name: 'isSafeHttpsUrl',
      target: target.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown): boolean {
          return toSafeHttpsHref(value) !== null;
        },
        defaultMessage(args: ValidationArguments): string {
          return `${args.property} must be an https URL without credentials, at most ${MAX_URL_LENGTH} characters`;
        },
      },
    });
  };
}
