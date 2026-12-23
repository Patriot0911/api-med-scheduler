import { registerAs } from '@nestjs/config';
import { readPositiveInt } from './positive-int';

export default registerAs('exports', () => ({
  maxLessons: readPositiveInt('EXPORTS_MAX_LESSONS', 20000),
  maxConcurrent: readPositiveInt('EXPORTS_MAX_CONCURRENT', 2),
}));
