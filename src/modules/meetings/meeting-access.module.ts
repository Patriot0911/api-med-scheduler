import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MeetingEntity } from './entities/meeting.entity';
import { MeetingAccessService } from './services/meeting-access.service';

/**
 * Only the meeting visibility rules, apart from MeetingsModule: MaterialAccessModule (material visibility, links) and
 * StatsModule (`nextMeeting`) use them, while MeetingsModule depends on the material rules — a separate module keeps the imports acyclic.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([MeetingEntity,]),
  ],
  providers: [MeetingAccessService,],
  exports: [MeetingAccessService,],
})
export class MeetingAccessModule {}
