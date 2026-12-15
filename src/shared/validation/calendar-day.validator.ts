import { applyDecorators } from '@nestjs/common';
import { IsDateString, Matches } from 'class-validator';

/** A calendar day `YYYY-MM-DD`, without time */
export const IsCalendarDay = () => applyDecorators(
  IsDateString({ strict: true, }),
  Matches(/^\d{4}-\d{2}-\d{2}$/, { message: ({ property, }) => `${property} must be a date in the YYYY-MM-DD format`, }),
);
