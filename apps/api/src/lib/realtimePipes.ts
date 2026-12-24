import { Dossier } from '../models/Dossier';
import { Petition } from '../models/Petition';
import { Post } from '../models/Post';
import { Reel } from '../models/Reel';
import { toDossierEvent, type StoredDossier } from './dossierEvent';
import { toPetitionEvent, type StoredPetition } from './petitionEvent';
import { toPostEvent, type StoredPost } from './postEvent';
import { toReelEvent, type StoredReel } from './reelEvent';
import {
  DOSSIER_CHANGED_EVENT,
  DOSSIERS_CHANNEL,
  PETITION_COUNTED_EVENT,
  PETITIONS_CHANNEL,
  POST_INSERTED_EVENT,
  POSTS_CHANNEL,
  REEL_INSERTED_EVENT,
  REELS_CHANNEL,
} from './realtime';
import type { ChangeStreamLike, RealtimePipe } from './changeStreams';

// Every collection that pushes live updates to the browsers
export const realtimePipes: RealtimePipe[] = [
  {
    name: 'posts',
    // The driver's ChangeStream has many overloads; only on('change' | 'error') and close() are used
    watch: (pipeline, options) => Post.watch(pipeline, options) as unknown as ChangeStreamLike,
    operations: ['insert'],
    channel: POSTS_CHANNEL,
    event: POST_INSERTED_EVENT,
    toPayload: (doc) => toPostEvent(doc as StoredPost),
  },
  {
    name: 'reels',
    watch: (pipeline, options) => Reel.watch(pipeline, options) as unknown as ChangeStreamLike,
    operations: ['insert'],
    channel: REELS_CHANNEL,
    event: REEL_INSERTED_EVENT,
    toPayload: (doc) => toReelEvent(doc as StoredReel),
  },
  {
    name: 'dossiers',
    // Created and edited dossiers (deletes have no document left to send and are not broadcast)
    watch: (pipeline, options) => Dossier.watch(pipeline, options) as unknown as ChangeStreamLike,
    operations: ['insert', 'update', 'replace'],
    channel: DOSSIERS_CHANNEL,
    event: DOSSIER_CHANGED_EVENT,
    toPayload: (doc) => toDossierEvent(doc as StoredDossier),
  },
  {
    name: 'petitions',
    // Every $inc is an update (the first signature is an upsert = insert): send the new total
    watch: (pipeline, options) => Petition.watch(pipeline, options) as unknown as ChangeStreamLike,
    operations: ['insert', 'update', 'replace'],
    channel: PETITIONS_CHANNEL,
    event: PETITION_COUNTED_EVENT,
    toPayload: (doc) => toPetitionEvent(doc as StoredPetition),
  },
];